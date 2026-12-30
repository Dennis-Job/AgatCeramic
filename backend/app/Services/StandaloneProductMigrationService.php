<?php

namespace App\Services;

use App\Models\Attribute;
use App\Models\Product;
use App\Models\ProductGroup;
use App\Models\ProductVariant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * @phpstan-type MigrationReporter callable('info'|'progress'|'warning'|'error', string): void
 * @phpstan-type CopiedFiles array<int, array{disk: string, path: string}>
 */
class StandaloneProductMigrationService
{
    public function __construct(
        private readonly ProductCompletenessService $productCompleteness,
        private readonly SeoRedirectHistory $redirects,
    ) {}

    /** @param MigrationReporter $report */
    public function run(bool $apply, bool $finalize, callable $report): bool
    {
        if (! Schema::hasTable('product_variants')) {
            $report('info', 'Legacy variant tables have already been removed.');

            return true;
        }
        if ($finalize) {
            return $this->finalize($apply, $report);
        }

        $products = Product::query()->whereHas('variants', fn ($query) => $query->whereNull('standalone_product_id'))
            ->with(['variants.attributeValues', 'attributeValues', 'images'])->orderBy('id')->get();
        $orphans = Product::query()->whereDoesntHave('variants')->whereNull('sku')->count();
        $report('progress', ($apply ? 'APPLY' : 'DRY-RUN').": {$products->count()} legacy product cards; {$orphans} zero-variant cards will remain inactive.");

        foreach ($products as $product) {
            if ($product->sku !== null) {
                $report('warning', "SKIP product {$product->id}: standalone commercial fields are already populated.");

                continue;
            }
            $variants = $product->variants->whereNull('standalone_product_id')->values()->all();
            [$canGroup, $axisIds, $reason] = $this->inferAxes($variants);
            $count = count($variants);
            $report('progress', "Product {$product->id}: {$count} offers; ".($canGroup ? 'group axes '.implode(',', $axisIds) : "no group ({$reason})"));
            if ($apply) {
                $this->migrateProduct($product, $variants, $canGroup, $axisIds, $report);
            }
        }

        if ($apply) {
            Product::query()->whereDoesntHave('variants')->whereNull('sku')->update(['is_active' => false]);
        }

        return true;
    }

    /**
     * @param  array<int, ProductVariant>  $variants
     * @param  array<int, int>  $axisIds
     * @param  MigrationReporter  $report
     */
    private function migrateProduct(Product $product, array $variants, bool $canGroup, array $axisIds, callable $report): void
    {
        $copiedFiles = [];
        try {
            DB::transaction(function () use ($product, $variants, $canGroup, $axisIds, $report, &$copiedFiles): void {
                $locked = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
                $baseSlug = $locked->slug;
                $baseActive = $locked->is_active;
                $memberIds = $this->convertOffers($product, $locked, $variants, $copiedFiles, $report);
                if ($baseActive && $locked->category?->is_active && $baseSlug !== $locked->slug) {
                    $this->redirects->record('/products/'.$baseSlug, $locked);
                }
                if ($canGroup && count($memberIds) >= 2) {
                    $this->syncGroup($product, $axisIds, $memberIds);
                }
            });
        } catch (\Throwable $exception) {
            foreach ($copiedFiles as $copied) {
                Storage::disk($copied['disk'])->delete($copied['path']);
            }
            throw $exception;
        }
        if ($copiedFiles !== []) {
            $report('warning', "Product {$product->id}: cloned galleries require visual review.");
        }
    }

    /**
     * @param  array<int, ProductVariant>  $variants
     * @param  CopiedFiles  $copiedFiles
     * @param  MigrationReporter  $report
     * @return array<int, int>
     */
    private function convertOffers(Product $source, Product $locked, array $variants, array &$copiedFiles, callable $report): array
    {
        $baseName = $locked->name;
        $baseSlug = $locked->slug;
        $baseActive = $locked->is_active;
        $memberIds = [];
        foreach ($variants as $index => $variant) {
            $offer = $this->saveOffer($locked, $variant, $index === 0, $baseName, $baseSlug);
            if ($index !== 0) {
                foreach ($source->attributeValues as $value) {
                    $offer->attributeValues()->create(['attribute_id' => $value->attribute_id, 'value' => $value->value]);
                }
                $this->cloneImages($source, $offer, $copiedFiles);
            }
            foreach ($variant->attributeValues as $value) {
                $offer->attributeValues()->updateOrCreate(['attribute_id' => $value->attribute_id], ['value' => $value->value]);
            }
            if ($variant->is_active && $baseActive) {
                try {
                    $this->productCompleteness->assertCanActivate($offer->load('category'));
                    $offer->update(['is_active' => true]);
                } catch (ValidationException) {
                    $report('warning', "Product {$offer->id} remains inactive because required standalone data is incomplete.");
                }
            }
            $variant->update(['standalone_product_id' => $offer->id]);
            $memberIds[] = $offer->id;
        }

        return $memberIds;
    }

    private function saveOffer(Product $locked, ProductVariant $variant, bool $first, string $baseName, string $baseSlug): Product
    {
        $offer = $first ? $locked : Product::query()->create([
            'category_id' => $locked->category_id,
            'brand_id' => $locked->brand_id,
            'name' => "{$baseName} — {$variant->name}",
            'slug' => $this->uniqueSlug($baseSlug.'-'.Str::slug($variant->sku)),
            'description' => $locked->description,
            'is_active' => false,
        ]);
        $offer->fill([
            'name' => "{$baseName} — {$variant->name}",
            'slug' => $this->uniqueSlug($baseSlug.'-'.Str::slug($variant->sku), $offer->id),
            'sku' => $variant->sku, 'article_number' => $variant->article_number,
            'barcode' => $variant->barcode, 'unit' => $variant->unit,
            'price' => $variant->price, 'old_price' => $variant->old_price,
            'stock_quantity' => $variant->stock_quantity,
            'is_active' => false,
        ])->save();

        return $offer;
    }

    /**
     * @param  array<int, int>  $axisIds
     * @param  array<int, int>  $memberIds
     */
    private function syncGroup(Product $product, array $axisIds, array $memberIds): void
    {
        $group = ProductGroup::query()->firstOrCreate(
            ['code' => 'legacy-'.$product->id],
            ['name' => $product->name],
        );
        $axisSortOrders = [];
        foreach ($axisIds as $position => $axisId) {
            $axisSortOrders[$axisId] = ['sort_order' => $position];
        }
        $group->axes()->sync($axisSortOrders);
        $group->products()->sync($memberIds);
    }

    /**
     * @param  array<int, ProductVariant>  $variants
     * @return array{bool, array<int, int>, string}
     */
    private function inferAxes(array $variants): array
    {
        if (count($variants) < 2) {
            return [false, [], 'fewer than two variants'];
        }
        $axisIds = collect($variants)
            ->flatMap(fn (ProductVariant $variant) => $variant->attributeValues->pluck('attribute_id'))
            ->filter(static fn (mixed $attributeId): bool => is_int($attributeId))
            ->unique()
            ->sort()
            ->values();
        if ($axisIds->isEmpty()) {
            return [false, [], 'no distinguishing attributes'];
        }
        $axisIdList = $axisIds->all();
        $axes = Attribute::query()->whereKey($axisIdList)->get();
        if ($axes->count() !== $axisIds->count() || $axes->contains(fn (Attribute $axis) => in_array($axis->type, ['text', 'multiselect'], true))) {
            return [false, $axisIdList, 'unsupported or missing axis'];
        }
        $tuples = [];
        foreach ($variants as $variant) {
            $values = $variant->attributeValues->keyBy('attribute_id');
            if ($axisIds->contains(fn (int $id) => ! $values->has($id))) {
                return [false, $axisIdList, 'incomplete axis values'];
            }
            $tupleValues = [];
            foreach ($axisIds as $id) {
                $value = $values->get($id);
                if ($value === null) {
                    return [false, $axisIdList, 'incomplete axis values'];
                }
                $tupleValues[] = $value->value;
            }
            $tuple = json_encode($tupleValues, JSON_THROW_ON_ERROR);
            if (isset($tuples[$tuple])) {
                return [false, $axisIdList, 'duplicate axis tuple'];
            }
            $tuples[$tuple] = true;
        }

        return [true, $axisIdList, ''];
    }

    /** @param CopiedFiles $copiedFiles */
    private function cloneImages(Product $source, Product $target, array &$copiedFiles): void
    {
        foreach ($source->images as $image) {
            $extension = pathinfo($image->path, PATHINFO_EXTENSION);
            $path = "product-images/{$target->id}/".Str::uuid().($extension ? ".{$extension}" : '');
            if (! Storage::disk($image->disk)->copy($image->path, $path)) {
                throw new \RuntimeException("Unable to clone {$image->path} for product {$target->id}.");
            }
            $copiedFiles[] = ['disk' => $image->disk, 'path' => $path];
            $target->images()->create([
                'disk' => $image->disk, 'path' => $path, 'mime_type' => $image->mime_type,
                'size' => $image->size, 'alt' => $image->alt, 'is_primary' => $image->is_primary,
                'sort_order' => $image->sort_order,
            ]);
        }
    }

    private function uniqueSlug(string $base, ?int $ignoreProductId = null): string
    {
        $slug = Str::limit($base, 230, '');
        $candidate = $slug;
        $suffix = 2;
        while (Product::query()
            ->where('slug', $candidate)
            ->when($ignoreProductId !== null, fn ($query) => $query->whereKeyNot($ignoreProductId))
            ->exists()) {
            $candidate = "{$slug}-".$suffix++;
        }

        return $candidate;
    }

    /** @param MigrationReporter $report */
    private function finalize(bool $apply, callable $report): bool
    {
        if (! $apply) {
            $report('error', '--finalize requires --apply.');

            return false;
        }
        $remaining = ProductVariant::query()->whereNull('standalone_product_id')->count();
        if ($remaining > 0) {
            $report('error', "Refusing finalization: {$remaining} legacy variants are not converted.");

            return false;
        }
        $count = ProductVariant::query()->count();
        ProductVariant::query()->delete();
        $report('info', "Removed {$count} verified converted legacy variant rows. Legacy tables remain for a later schema cleanup migration.");

        return true;
    }
}
