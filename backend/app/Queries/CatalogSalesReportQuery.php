<?php

namespace App\Queries;

use App\Enums\CatalogSalesDimension;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\Grammars\SQLiteGrammar;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-type SalesRow array{id: ?int, name: string, sku: ?string, orders_count: int, quantity: ?int, sales_amount: string}
 * @phpstan-type SalesPagination array{current_page: int, last_page: int, per_page: int, total: int, from: ?int, to: ?int}
 */
class CatalogSalesReportQuery
{
    private const PER_PAGE = 25;

    /** @return array{month: string, timezone: string, start_date: string, end_date: string, dimension: string, rows: list<SalesRow>, pagination: SalesPagination} */
    public function forMonth(string $month, CatalogSalesDimension $dimension, int $page): array
    {
        $calendar = OrderAnalyticsCalendar::forMonth($month);
        $result = $this->rankedGroups($calendar, $dimension)->paginate(self::PER_PAGE, page: $page);

        $rows = [];
        /** @var object{group_id: int|numeric-string|null, name: string, sku: ?string, orders_count: int|numeric-string, quantity: int|numeric-string|null, sales_amount: string} $row */
        foreach ($result->items() as $row) {
            $rows[] = [
                'id' => $row->group_id === null ? null : (int) $row->group_id,
                'name' => $row->name,
                'sku' => $row->sku,
                'orders_count' => (int) $row->orders_count,
                'quantity' => $row->quantity === null ? null : (int) $row->quantity,
                'sales_amount' => $row->sales_amount,
            ];
        }

        return [
            'month' => $month,
            ...$calendar->metadata(),
            'dimension' => $dimension->value,
            'rows' => $rows,
            'pagination' => [
                'current_page' => $result->currentPage(),
                'last_page' => $result->lastPage(),
                'per_page' => $result->perPage(),
                'total' => $result->total(),
                'from' => $result->firstItem(),
                'to' => $result->lastItem(),
            ],
        ];
    }

    private function rankedGroups(OrderAnalyticsCalendar $calendar, CatalogSalesDimension $dimension): Builder
    {
        $groups = $this->groups($calendar, $dimension);
        $amount = $groups->getGrammar() instanceof SQLiteGrammar
            ? "printf('%.2f', sales.amount)"
            : 'CAST(sales.amount AS TEXT)';
        $query = DB::query()->fromSub($groups, 'sales')
            ->join('order_items as sample', 'sample.id', '=', 'sales.sample_id')
            ->select('sales.group_id', 'sales.orders_count', 'sales.quantity')
            ->selectRaw("{$amount} AS sales_amount")
            ->orderByDesc('sales.amount')
            ->orderBy('sales.sample_id');

        $this->selectLabels($query, $dimension);

        return $query;
    }

    private function groups(OrderAnalyticsCalendar $calendar, CatalogSalesDimension $dimension): Builder
    {
        $groups = $calendar->ordersInRange('paid_at')->fullyPaid()->toBase()
            ->join('order_items', 'order_items.order_id', '=', 'orders.id')
            ->selectRaw('COUNT(DISTINCT orders.id) AS orders_count');

        $amount = $groups->getGrammar() instanceof SQLiteGrammar
            ? 'ROUND(TOTAL(order_items.line_total), 2)'
            : 'SUM(order_items.line_total)';
        $groups->selectRaw("{$amount} AS amount");

        if ($dimension === CatalogSalesDimension::Product) {
            $id = 'COALESCE(order_items.catalog_product_id, order_items.product_id)';

            return $groups->selectRaw("{$id} AS group_id")
                ->selectRaw("CASE WHEN {$id} IS NULL THEN order_items.product_name END AS legacy_name")
                ->selectRaw("CASE WHEN {$id} IS NULL THEN order_items.product_sku END AS legacy_sku")
                ->selectRaw('MAX(order_items.id) AS sample_id, SUM(order_items.quantity) AS quantity')
                ->groupBy('group_id', 'legacy_name', 'legacy_sku');
        }

        // A stored product ID distinguishes historical attribution from an old line, including an intentional null brand.
        $field = $dimension === CatalogSalesDimension::Category ? 'category_id' : 'brand_id';

        return $groups->leftJoin('products as current_product', 'current_product.id', '=', 'order_items.product_id')
            ->selectRaw("CASE WHEN order_items.catalog_product_id IS NULL THEN current_product.{$field} ELSE order_items.catalog_{$field} END AS group_id")
            ->selectRaw('CASE WHEN order_items.catalog_product_id IS NULL AND current_product.id IS NULL THEN 1 ELSE 0 END AS catalog_missing')
            ->selectRaw('COALESCE(MAX(CASE WHEN order_items.catalog_product_id IS NOT NULL THEN order_items.id END), MAX(order_items.id)) AS sample_id')
            ->selectRaw('NULL AS quantity')
            ->groupBy('group_id', 'catalog_missing');
    }

    private function selectLabels(Builder $query, CatalogSalesDimension $dimension): void
    {
        match ($dimension) {
            CatalogSalesDimension::Product => $query->addSelect('sample.product_name as name', 'sample.product_sku as sku'),
            CatalogSalesDimension::Category => $query
                ->leftJoin('categories', 'categories.id', '=', 'sales.group_id')
                ->selectRaw('COALESCE(sample.catalog_category_name, categories.name, ?) AS name, NULL AS sku', ['Категория не определена']),
            CatalogSalesDimension::Brand => $query
                ->leftJoin('brands', 'brands.id', '=', 'sales.group_id')
                ->selectRaw('COALESCE(sample.catalog_brand_name, brands.name, CASE WHEN sales.catalog_missing = 1 THEN ? ELSE ? END) AS name, NULL AS sku', ['Бренд не определён', 'Без бренда']),
        };
    }
}
