<?php

namespace Tests\Feature\Api;

use App\Enums\PaymentStatus;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CatalogSalesReportTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/analytics/catalog-sales';

    public function test_report_requires_analytics_permission_and_validates_the_filters(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($this->userWithRole('order-manager'));
        $this->getJson(self::URL)->assertForbidden();
        $this->actingAs($this->userWithRole('analyst'));

        foreach ([
            ['', 'month'],
            ['?month=2026-2&dimension=brand', 'month'],
            ['?month=2026-02', 'dimension'],
            ['?month=2026-02&dimension=product_type', 'dimension'],
            ['?month=2026-02&dimension[]=brand', 'dimension'],
            ['?month=2026-02&dimension=category&page=0', 'page'],
            ['?month=2026-02&dimension=category&page=2147483648', 'page'],
            ['?month=2026-02&dimension=category&page[]=1', 'page'],
        ] as [$query, $field]) {
            $this->getJson(self::URL.$query)->assertUnprocessable()
                ->assertJsonStructure(['error' => ['details' => [$field]]]);
        }
    }

    public function test_report_groups_order_line_amounts_by_full_payment_date_and_counts_unique_orders(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $category = Category::factory()->create(['name' => 'Плитка']);
        $product = Product::factory()->for($category)->create();
        $other = Product::factory()->for($category)->create();
        $first = $this->order('2026-01-31 21:00:00', '0.30');
        $last = $this->order('2026-02-28 20:59:59', '0.40');
        $this->item($first, $product->id, '0.10', ['quantity' => 2, 'product_name' => 'Плитка из заказа', 'product_sku' => 'ORDER-1']);
        $this->item($first, $other->id, '0.20');
        $this->item($last, $product->id, '0.40', ['quantity' => 3, 'product_name' => 'Плитка из заказа', 'product_sku' => 'ORDER-1']);

        foreach ([
            $this->order('2026-01-31 20:59:59', '900.00'),
            $this->order('2026-02-28 21:00:00', '900.00'),
            $this->order('2026-02-10 10:00:00', '900.00', PaymentStatus::PartiallyPaid),
            $this->order('2026-02-10 10:00:00', '900.00', PaymentStatus::Refunded),
            $this->order('2026-02-10 10:00:00', null),
            $this->order(null, '900.00'),
        ] as $excluded) {
            $this->item($excluded, $product->id, '900.00');
        }

        $this->getJson(self::URL.'?month=2026-02&dimension=category')->assertOk()->assertExactJson(['data' => [
            'month' => '2026-02', 'dimension' => 'category', 'timezone' => 'Europe/Moscow',
            'start_date' => '2026-02-01', 'end_date' => '2026-02-28',
            'rows' => [$this->row($category->id, 'Плитка', '0.70', 2)],
            'pagination' => ['current_page' => 1, 'last_page' => 1, 'per_page' => 25, 'total' => 1, 'from' => 1, 'to' => 1],
        ]]);
        $this->getJson(self::URL.'?month=2026-02&dimension=product')->assertOk()->assertJsonCount(2, 'data.rows')
            ->assertJsonPath('data.rows.0', $this->row($product->id, 'Плитка из заказа', '0.50', 2, 'ORDER-1', 5));
    }

    public function test_snapshots_survive_catalog_changes_and_legacy_positions_use_current_catalog_when_available(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $currentCategory = Category::factory()->create(['name' => 'Текущая категория']);
        $currentBrand = Brand::factory()->create(['name' => 'Текущий бренд']);
        $previousCategory = Category::factory()->create(['name' => 'Переименованная категория']);
        $previousBrand = Brand::factory()->create(['name' => 'Переименованный бренд']);
        $product = Product::factory()->for($currentCategory)->for($currentBrand)->create();
        $unbranded = Product::factory()->for($currentCategory)->create(['brand_id' => null]);
        $deleted = Product::factory()->for($currentCategory)->for($currentBrand)->create();
        $order = $this->order('2026-02-10 10:00:00', '10.00');
        $snapshot = [
            'catalog_category_id' => $previousCategory->id, 'catalog_category_name' => 'Категория в заказе',
            'catalog_brand_id' => $previousBrand->id, 'catalog_brand_name' => 'Бренд в заказе',
        ];
        $this->item($order, $product->id, '3.00', ['catalog_product_id' => $product->id, ...$snapshot]);
        $this->item($order, $product->id, '2.00');
        $this->item($order, $unbranded->id, '1.00');
        $this->item($order, $deleted->id, '1.00', [
            'catalog_product_id' => $deleted->id, 'product_name' => 'Удалённый товар со снимком', ...$snapshot,
        ]);
        $this->item($order, $deleted->id, '1.00', ['product_name' => 'Удалённый товар без снимка', 'product_sku' => 'OLD-1']);
        $this->item($order, $deleted->id, '0.50', ['product_name' => 'Удалённый товар без снимка', 'product_sku' => 'OLD-1']);
        $this->item($order, $product->id, '1.50', [
            'catalog_product_id' => $product->id, 'catalog_category_id' => $currentCategory->id,
            'catalog_category_name' => 'Сохранённое название текущей категории',
        ]);
        $deletedId = $deleted->id;
        $deleted->delete();
        $previousBrand->delete();
        $previousCategory->delete();

        $this->getJson(self::URL.'?month=2026-02&dimension=category')->assertOk()->assertJsonPath('data.rows', [
            $this->row($currentCategory->id, 'Сохранённое название текущей категории', '4.50', 1),
            $this->row($previousCategory->id, 'Категория в заказе', '4.00', 1),
            $this->row(null, 'Категория не определена', '1.50', 1),
        ]);
        $this->getJson(self::URL.'?month=2026-02&dimension=brand')->assertOk()->assertJsonPath('data.rows', [
            $this->row($previousBrand->id, 'Бренд в заказе', '4.00', 1),
            $this->row(null, 'Без бренда', '2.50', 1),
            $this->row($currentBrand->id, 'Текущий бренд', '2.00', 1),
            $this->row(null, 'Бренд не определён', '1.50', 1),
        ]);
        $this->getJson(self::URL.'?month=2026-02&dimension=product')->assertOk()->assertJsonCount(4, 'data.rows')
            ->assertJsonPath('data.rows.0.sales_amount', '6.50')
            ->assertJsonPath('data.rows.1', $this->row(null, 'Удалённый товар без снимка', '1.50', 1, 'OLD-1', 2))
            ->assertJsonFragment($this->row($deletedId, 'Удалённый товар со снимком', '1.00', 1, '1000001', 1));
    }

    public function test_ranked_groups_paginate_without_losing_tied_rows(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $order = $this->order('2026-02-10 10:00:00', '27.00');
        $category = Category::factory()->create();
        $products = Product::factory()->count(27)->for($category)->create(['brand_id' => null]);
        foreach ($products as $product) {
            $this->item($order, $product->id, '1.00');
        }

        $url = self::URL.'?month=2026-02&dimension=product';
        $this->getJson($url)->assertOk()->assertJsonCount(25, 'data.rows')
            ->assertJsonPath('data.rows.24.id', $products[24]->id)
            ->assertJsonPath('data.pagination.last_page', 2);
        $this->getJson($url.'&page=2')->assertOk()->assertJsonCount(2, 'data.rows')
            ->assertJsonPath('data.rows.0.id', $products[25]->id)
            ->assertJsonPath('data.rows.1.id', $products[26]->id)
            ->assertJsonPath('data.pagination', ['current_page' => 2, 'last_page' => 2, 'per_page' => 25, 'total' => 27, 'from' => 26, 'to' => 27]);
        $this->getJson($url.'&page=3')->assertOk()->assertJsonCount(0, 'data.rows')
            ->assertJsonPath('data.pagination', ['current_page' => 3, 'last_page' => 2, 'per_page' => 25, 'total' => 27, 'from' => null, 'to' => null]);
        $this->getJson(self::URL.'?month=2026-01&dimension=product')->assertOk()->assertJsonCount(0, 'data.rows')
            ->assertJsonPath('data.pagination.total', 0);
    }

    public function test_postgres_keeps_cents_and_ranks_amounts_above_the_single_order_limit(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Requires PostgreSQL exact numeric storage.');
        }

        $this->actingAs($this->userWithRole('analyst'));
        $products = Product::factory()->count(2)->create();
        foreach (['999999999999999999.98', '999999999999999999.99'] as $amount) {
            foreach ($products as $product) {
                $this->item($this->order('2026-02-01 10:00:00', $amount), $product->id, $amount);
            }
        }
        $this->item($this->order('2026-02-01 10:00:00', '0.04'), $products[1]->id, '0.04');

        $this->getJson(self::URL.'?month=2026-02&dimension=product')->assertOk()
            ->assertJsonPath('data.rows.0.id', $products[1]->id)
            ->assertJsonPath('data.rows.0.sales_amount', '2000000000000000000.01')
            ->assertJsonPath('data.rows.1.sales_amount', '1999999999999999999.97');
    }

    private function order(?string $paidAt, ?string $amount, PaymentStatus $status = PaymentStatus::Paid): Order
    {
        return Order::factory()->create([
            'created_at' => '2026-01-01 10:00:00', 'total_amount' => $amount ?? '900.00',
            'payment_status' => $status, 'paid_at' => $paidAt, 'payment_amount' => $amount,
        ]);
    }

    /** @param array<string, mixed> $attributes */
    private function item(Order $order, int $productId, string $total, array $attributes = []): void
    {
        OrderItem::factory()->for($order)->create(['product_id' => $productId, 'line_total' => $total, ...$attributes]);
    }

    /** @return array{id: ?int, name: string, sku: ?string, orders_count: int, quantity: ?int, sales_amount: string} */
    private function row(?int $id, string $name, string $amount, int $orders, ?string $sku = null, ?int $quantity = null): array
    {
        return ['id' => $id, 'name' => $name, 'sku' => $sku, 'orders_count' => $orders, 'quantity' => $quantity, 'sales_amount' => $amount];
    }

    private function userWithRole(string $slug): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
