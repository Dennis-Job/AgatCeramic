<?php

namespace Tests\Feature\Api;

use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AdminOrderWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    public function test_order_viewer_can_filter_the_list_and_read_the_complete_snapshot(): void
    {
        $viewer = $this->orderViewer();
        $matching = Order::factory()->create([
            'customer_name' => 'Иван Петров',
            'customer_email' => 'ivan@example.test',
            'delivery_address' => 'Москва, ул. Пример, 1',
            'customer_comment' => 'Позвонить за час',
            'payment_status' => PaymentStatus::Pending,
        ]);
        OrderItem::factory()->for($matching)->create(['product_name' => 'Керамогранит', 'quantity' => 2]);
        Order::factory()->create(['customer_name' => 'Другой покупатель', 'status' => 'processing']);

        $this->actingAs($viewer)
            ->getJson('/api/v1/admin/orders?search='.rawurlencode('Иван').'&payment_status=pending')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $matching->id)
            ->assertJsonPath('data.0.customer.name', 'Иван Петров')
            ->assertJsonPath('data.0.items.0.product_name', 'Керамогранит');

        $this->actingAs($viewer)
            ->getJson("/api/v1/admin/orders/{$matching->id}")
            ->assertOk()
            ->assertJsonPath('data.delivery_address', 'Москва, ул. Пример, 1')
            ->assertJsonPath('data.customer_comment', 'Позвонить за час')
            ->assertJsonPath('data.customer.email', 'ivan@example.test')
            ->assertJsonPath('data.items.0.quantity', 2);
    }

    public function test_order_workspace_requires_order_view_permission(): void
    {
        $order = Order::factory()->create();
        $unauthorized = User::factory()->create();

        $this->actingAs($unauthorized)->getJson('/api/v1/admin/orders')->assertForbidden();
        $this->actingAs($unauthorized)->getJson('/api/v1/admin/orders?statuses=invalid')->assertForbidden();
        $this->actingAs($unauthorized)->getJson('/api/v1/admin/order-summaries?statuses=invalid')->assertForbidden();
        $this->actingAs($unauthorized)->getJson("/api/v1/admin/orders/{$order->id}")->assertForbidden();
    }

    public function test_order_summaries_only_return_row_fields(): void
    {
        $this->getJson('/api/v1/admin/order-summaries')->assertUnauthorized();

        $viewer = $this->orderViewer();
        $order = Order::factory()->create([
            'assignee_id' => $viewer->id,
            'created_at' => '2026-10-01 10:00:00',
        ]);
        OrderItem::factory()->for($order)->create(['product_id' => null]);
        $anonymized = Order::factory()->create([
            'customer_name' => null,
            'customer_phone' => null,
            'customer_email' => null,
            'delivery_address' => null,
            'created_at' => '2026-10-02 10:00:00',
        ]);

        $this->actingAs($viewer)->getJson('/api/v1/admin/order-summaries?per_page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $anonymized->id)
            ->assertJsonPath('data.0.customer', ['name' => null, 'phone' => null])
            ->assertJsonPath('data.0.assignee', null)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('links.next', url('/api/v1/admin/order-summaries?per_page=1&page=2'));

        $this->getJson('/api/v1/admin/order-summaries?per_page=1&page=2')
            ->assertOk()
            ->assertExactJsonStructure([
                'data' => ['*' => [
                    'id', 'order_number', 'customer' => ['name', 'phone'], 'status',
                    'assignee' => ['id', 'name'], 'payment_status', 'total_amount', 'created_at',
                ]],
                'links' => ['first', 'last', 'prev', 'next'],
                'meta' => ['current_page', 'from', 'last_page', 'links', 'path', 'per_page', 'to', 'total'],
            ])
            ->assertJsonPath('data.0.id', $order->id)
            ->assertJsonPath('data.0.assignee', ['id' => $viewer->id, 'name' => $viewer->name])
            ->assertJsonPath('data.0.total_amount', '1000.00')
            ->assertJsonPath('data.0.payment_status', 'not_paid');

        $this->getJson("/api/v1/admin/orders/{$order->id}")
            ->assertOk()
            ->assertJsonPath('data.items.0.product_name', 'Товар');

        $anonymized->forceFill(['created_at' => null])->save();
        $this->getJson('/api/v1/admin/order-summaries?search='.$anonymized->order_number)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.created_at', null);
    }

    public function test_order_summaries_omit_the_items_query_at_different_page_sizes(): void
    {
        $viewer = $this->orderViewer();
        Order::factory()->count(100)
            ->has(OrderItem::factory()->count(3)->state(['product_id' => null]), 'items')
            ->create([
                'assignee_id' => $viewer->id,
                'customer_name' => 'Покупатель заказа',
                'customer_email' => 'buyer@example.test',
                'delivery_address' => 'Москва, ул. Пример, 1',
                'customer_comment' => str_repeat('Позвонить перед доставкой. ', 5),
            ]);
        $this->actingAs($viewer);

        foreach ([5, 25, 100] as $perPage) {
            $measurements = [];
            foreach (['orders', 'order-summaries'] as $path) {
                DB::flushQueryLog();
                DB::enableQueryLog();
                try {
                    $response = $this->getJson("/api/v1/admin/{$path}?per_page={$perPage}")
                        ->assertOk()->assertJsonCount($perPage, 'data');
                    $queries = array_column(DB::getQueryLog(), 'query');
                } finally {
                    DB::disableQueryLog();
                    DB::flushQueryLog();
                }

                $itemQueries = array_filter($queries, fn (string $sql): bool => str_contains($sql, 'from "order_items"'));
                $this->assertCount($path === 'orders' ? 1 : 0, $itemQueries);
                $measurements[$path] = ['queries' => count($queries), 'bytes' => strlen((string) $response->getContent())];
            }

            $this->assertSame($measurements['orders']['queries'] - 1, $measurements['order-summaries']['queries']);
            $this->assertLessThan($measurements['orders']['bytes'], $measurements['order-summaries']['bytes']);
        }
    }

    /** @return array<string, array{string}> */
    public static function orderListPaths(): array
    {
        return [
            'full' => ['/api/v1/admin/orders'],
            'summary' => ['/api/v1/admin/order-summaries'],
        ];
    }

    #[DataProvider('orderListPaths')]
    public function test_order_list_supports_every_documented_filter_and_pagination(string $path): void
    {
        $viewer = $this->orderViewer();
        $matching = Order::factory()->create([
            'order_number' => 'AC-20260916-FILTER',
            'customer_name' => 'Фильтруемый покупатель',
            'customer_phone' => '+79990001122',
            'customer_email' => 'filter@example.test',
            'assignee_id' => $viewer->id,
            'status' => 'processing',
            'payment_status' => PaymentStatus::Pending,
        ]);
        Order::factory()->create([
            'customer_name' => 'Другой покупатель',
            'status' => 'new',
            'payment_status' => PaymentStatus::NotPaid,
        ]);

        foreach (['FILTER', 'Фильтруемый', '0001122', '+7 (999) 000-11-22', 'filter@example.test'] as $search) {
            $this->actingAs($viewer)->getJson($path.'?search='.rawurlencode($search))
                ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        }

        $this->actingAs($viewer)->getJson($path.'?status=processing')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        $this->actingAs($viewer)->getJson($path.'?payment_status=pending')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        $this->actingAs($viewer)->getJson($path.'?assignee_id='.$viewer->id)
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $matching->id);
        $this->actingAs($viewer)->getJson($path.'?unassigned=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.assignee', null);
        $this->actingAs($viewer)->getJson($path.'?per_page=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.per_page', 1);
    }

    #[DataProvider('orderListPaths')]
    public function test_multiple_statuses_are_filtered_before_payment_and_pagination(string $path): void
    {
        $this->actingAs($this->orderViewer());
        foreach (['new', 'processing', 'awaiting_clarification', 'confirmed', 'awaiting_payment', 'paid', 'picking', 'shipped', 'completed', 'cancelled'] as $status) {
            Order::factory()->create(['status' => $status, 'payment_status' => PaymentStatus::NotPaid]);
        }
        $paid = Order::factory()->create(['status' => 'picking', 'payment_status' => PaymentStatus::Paid]);
        $filter = http_build_query(['statuses' => ['processing', 'awaiting_clarification', 'confirmed', 'awaiting_payment', 'paid', 'picking']]);

        $this->getJson($path.'?'.$filter.'&per_page=2')->assertOk()
            ->assertJsonPath('meta.total', 7)->assertJsonCount(2, 'data');
        $this->getJson($path.'?'.$filter.'&payment_status=paid')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $paid->id);
    }

    #[DataProvider('orderListPaths')]
    public function test_multiple_statuses_require_valid_distinct_codes_and_cannot_mix_with_single_status(string $path): void
    {
        $this->actingAs($this->orderViewer());
        foreach ([['statuses' => 'processing'], ['statuses' => ['unknown']], ['statuses' => ['new', 'new']], ['statuses' => [['new']]], ['statuses' => ['new'], 'status' => 'new']] as $filters) {
            $this->getJson($path.'?'.http_build_query($filters))->assertUnprocessable();
        }
    }

    public function test_multiple_statuses_are_validated_in_one_query_with_indexed_errors(): void
    {
        $this->actingAs($this->orderViewer());
        $statuses = ['processing', 'awaiting_clarification', 'confirmed', 'awaiting_payment', 'paid', 'picking'];

        DB::enableQueryLog();
        try {
            $this->getJson('/api/v1/admin/orders?'.http_build_query(['statuses' => $statuses]))->assertOk();
            $statusQueries = array_filter(DB::getQueryLog(), fn (array $entry): bool => str_contains($entry['query'], 'from "order_statuses"'));
            self::assertCount(1, $statusQueries);
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }

        $filters = ['statuses' => ['new', 'unknown-first', 'processing', 'unknown-second']];
        $this->getJson('/api/v1/admin/orders?'.http_build_query($filters))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['statuses.1', 'statuses.3'], 'error.details')
            ->assertJsonMissingValidationErrors(['statuses.0', 'statuses.2'], 'error.details');
    }

    private function orderViewer(): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $role = Role::factory()->create();
        $role->permissions()->attach(Permission::query()->where('code', 'orders.view')->sole());
        $user = User::factory()->create();
        $user->roles()->attach($role);

        return $user;
    }
}
