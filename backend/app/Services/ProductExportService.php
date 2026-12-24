<?php

namespace App\Services;

use App\Models\Attribute;
use App\Models\Product;
use App\Models\User;
use App\Queries\ProductQuery;
use App\Support\ProductExportColumns;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\LazyCollection;
use RuntimeException;
use Throwable;

class ProductExportService
{
    public const CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    public function __construct(
        private readonly ProductQuery $productQuery,
        private readonly AuditLogService $audit,
        private readonly ProductExportWorkbookWriter $workbook,
    ) {}

    /**
     * @param  array<string, mixed>  $filters
     * @return array{path: string, name: string}
     */
    public function create(array $filters, User $actor): array
    {
        $columns = $this->columns($filters);
        $path = tempnam(storage_path('app'), 'product-export-');

        if ($path === false) {
            throw new RuntimeException('Не удалось создать временный файл экспорта.');
        }

        try {
            $count = $this->workbook->write($path, $columns, $this->products($filters));
            $this->audit->record($actor, 'product.exported', metadata: ['affected_records' => $count]);
        } catch (Throwable $exception) {
            @unlink($path);
            throw $exception;
        }

        return [
            'path' => $path,
            'name' => 'products-'.now()->format('Y-m-d-His').'.xlsx',
        ];
    }

    /** @param array<string, mixed> $filters */
    private function columns(array $filters): ProductExportColumns
    {
        $imageCount = $this->productQuery->maximumImageCount($filters);
        $attributes = Attribute::query()
            ->where('attributes.slug', '!=', 'kollektsiya')
            ->leftJoin('attribute_groups as export_groups', 'export_groups.id', '=', 'attributes.attribute_group_id')
            ->select('attributes.*')
            ->with('options')
            ->orderByRaw('CASE WHEN export_groups.id IS NULL THEN 1 ELSE 0 END')
            ->orderBy('export_groups.sort_order')
            ->orderBy('export_groups.name')
            ->orderBy('export_groups.id')
            ->orderBy('attributes.sort_order')
            ->orderBy('attributes.name')
            ->orderBy('attributes.id')
            ->get();

        return new ProductExportColumns($attributes, $imageCount);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return LazyCollection<int, Product>
     */
    private function products(array $filters): LazyCollection
    {
        return $this->productQuery->filtered($filters)
            ->with(['category', 'brand', 'collection', 'images' => fn (Relation $query): Relation => $query->orderByDesc('is_primary')->orderBy('sort_order')->orderBy('id'), 'groupMembership.group', 'attributeValues'])
            ->lazy(500);
    }
}
