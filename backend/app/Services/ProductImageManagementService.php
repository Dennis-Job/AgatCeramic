<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class ProductImageManagementService
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
        private readonly StorageCleanupService $storageCleanupService,
    ) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, Product $product, UploadedFile $file, array $attributes): ProductImage
    {
        $path = null;

        try {
            return DB::transaction(function () use ($actor, $product, $file, $attributes, &$path): ProductImage {
                $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
                $imagesBefore = $this->captureImages($product);
                $ordinal = $this->nextOrdinal($product);
                $baseName = "{$product->sku}_{$ordinal}";
                $directory = "product-images/{$product->id}";
                $fileName = "{$baseName}.{$this->extensionFor($file)}";
                $path = $file->storePubliclyAs($directory, $fileName, 'public');
                if (! is_string($path)) {
                    throw new RuntimeException('Unable to store the product image.');
                }

                $isPrimary = ($attributes['is_primary'] ?? false) || ! $product->images()->exists();
                if ($isPrimary) {
                    $product->images()->update(['is_primary' => false]);
                }

                $image = $product->images()->create([
                    ...$this->imageAttributes($attributes, true),
                    'disk' => 'public',
                    'path' => $path,
                    'mime_type' => $file->getMimeType(),
                    'size' => $file->getSize(),
                    'alt' => $baseName,
                    'is_primary' => $isPrimary,
                ]);
                $this->auditLogService->record($actor, 'product.image-uploaded', $image);
                $this->recordAutomaticImageChanges($actor, $product, $imagesBefore, $image->id);

                return $image;
            });
        } catch (\Throwable $exception) {
            if (is_string($path)) {
                $this->storageCleanupService->schedule('public', $path);
            }
            throw $exception;
        }
    }

    private function nextOrdinal(Product $product): int
    {
        if (! is_string($product->sku)) {
            throw new RuntimeException('A product image requires a SKU.');
        }
        $pattern = '/^'.preg_quote($product->sku, '/').'_(\d+)\.[^.]+$/';
        $ordinal = $product->images()
            ->pluck('path')
            ->filter(static fn (mixed $path): bool => is_string($path))
            ->map(function (string $path) use ($pattern): int {
                return preg_match($pattern, basename($path), $matches) === 1 ? (int) $matches[1] : 0;
            })
            ->max() + 1;

        while (Storage::disk('public')->exists("product-images/{$product->id}/{$product->sku}_{$ordinal}.jpg")
            || Storage::disk('public')->exists("product-images/{$product->id}/{$product->sku}_{$ordinal}.png")
            || Storage::disk('public')->exists("product-images/{$product->id}/{$product->sku}_{$ordinal}.webp")) {
            $ordinal++;
        }

        return $ordinal;
    }

    private function extensionFor(UploadedFile $file): string
    {
        return match ($file->getMimeType()) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => throw new RuntimeException('Unsupported product image type.'),
        };
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Product $product, ProductImage $image, array $attributes): ProductImage
    {
        return DB::transaction(function () use ($actor, $product, $image, $attributes): ProductImage {
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            $image = $product->images()->findOrFail($image->id);
            $imagesBefore = $this->captureImages($product);
            $isPrimary = $attributes['is_primary'] ?? $image->is_primary;
            if ($isPrimary) {
                $product->images()->whereKeyNot($image->id)->update(['is_primary' => false]);
            } elseif ($image->is_primary && ! $product->images()->whereKeyNot($image->id)->exists()) {
                $isPrimary = true;
            } elseif ($image->is_primary) {
                $replacement = $product->images()->whereKeyNot($image->id)->orderBy('sort_order')->orderBy('id')->first();
                $image->fill([...$this->imageAttributes($attributes), 'is_primary' => false])->save();
                $replacement?->update(['is_primary' => true]);
                $this->auditLogService->recordUpdated($actor, 'product.image-updated', $image, $imagesBefore[$image->id]);
                $this->recordAutomaticImageChanges($actor, $product, $imagesBefore, $image->id);

                return $image;
            }

            $image->fill([...$this->imageAttributes($attributes), 'is_primary' => $isPrimary])->save();
            $this->auditLogService->recordUpdated($actor, 'product.image-updated', $image, $imagesBefore[$image->id]);
            $this->recordAutomaticImageChanges($actor, $product, $imagesBefore, $image->id);

            return $image;
        });
    }

    /**
     * @param  list<int>  $imageIds
     * @return list<ProductImage>
     */
    public function reorder(User $actor, Product $product, array $imageIds): array
    {
        return DB::transaction(function () use ($actor, $product, $imageIds): array {
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            $images = $product->images()->get()->keyBy('id')->all();
            $requestedIds = $imageIds;
            $currentIds = array_keys($images);
            sort($requestedIds);
            sort($currentIds);
            if ($requestedIds !== $currentIds) {
                throw ValidationException::withMessages([
                    'image_ids' => 'Список фотографий не совпадает с текущей галереей. Откройте редактор заново и повторите перенос.',
                ]);
            }

            $ordered = array_map(fn (int $id): ProductImage => $images[$id], $imageIds);

            // Write the new primary last so the partial unique index holds throughout.
            foreach (array_reverse($ordered, preserve_keys: true) as $position => $image) {
                $before = $this->auditLogService->capture($image);
                $image->fill(['sort_order' => $position, 'is_primary' => $position === 0]);
                if ($image->isDirty()) {
                    $image->save();
                    $this->auditLogService->recordUpdated($actor, 'product.image-updated', $image, $before);
                }
            }

            return $ordered;
        });
    }

    public function delete(User $actor, Product $product, ProductImage $image): void
    {
        $image = DB::transaction(function () use ($actor, $product, $image): ProductImage {
            $product = Product::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            $image = $product->images()->findOrFail($image->id);
            $imagesBefore = $this->captureImages($product);
            $replacement = $image->is_primary
                ? $product->images()->whereKeyNot($image->id)->orderBy('sort_order')->orderBy('id')->first()
                : null;
            $this->auditLogService->record($actor, 'product.image-deleted', $image);
            $this->storageCleanupService->schedule($image->disk, $image->path);
            $image->delete();
            $replacement?->update(['is_primary' => true]);
            $this->recordAutomaticImageChanges($actor, $product, $imagesBefore, $image->id);

            return $image;
        });

    }

    /** @return array<int, array<string, mixed>> */
    private function captureImages(Product $product): array
    {
        return $product->images()->get()->mapWithKeys(
            fn (ProductImage $image): array => [$image->id => $this->auditLogService->capture($image)],
        )->all();
    }

    /** @param array<int, array<string, mixed>> $before */
    private function recordAutomaticImageChanges(User $actor, Product $product, array $before, int $triggerImageId): void
    {
        foreach ($product->images()->whereKeyNot($triggerImageId)->get() as $image) {
            if (isset($before[$image->id])) {
                $this->auditLogService->recordUpdated($actor, 'product.image-updated', $image, $before[$image->id], [
                    'automatic' => true,
                    'trigger_image_id' => $triggerImageId,
                ]);
            }
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function imageAttributes(array $attributes, bool $excludeAlt = false): array
    {
        unset($attributes['is_primary']);

        if ($excludeAlt) {
            unset($attributes['alt']);
        }

        return $attributes;
    }
}
