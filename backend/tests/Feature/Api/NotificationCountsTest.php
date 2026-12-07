<?php

namespace Tests\Feature\Api;

use App\Models\ContactRequest;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class NotificationCountsTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/admin/notification-counts';

    public function test_returns_only_new_totals_and_reads_no_list_records_or_order_items(): void
    {
        $staff = $this->staffWithPermissions('orders.view', 'contacts.view');
        $orders = Order::factory()->count(5)->create([
            'customer_name' => 'Покупатель',
            'customer_email' => 'customer@example.test',
            'delivery_address' => 'Тестовый адрес',
        ]);
        $product = Product::factory()->create();
        foreach ($orders as $order) {
            OrderItem::factory()->count(2)->for($order)->for($product)->create();
        }
        foreach (['callback', 'email', 'partner', 'callback', 'email'] as $type) {
            ContactRequest::factory()->create(['type' => $type, 'name' => 'Покупатель']);
        }
        $closedOrder = Order::factory()->create(['status' => 'completed']);
        ContactRequest::factory()->create(['status' => 'completed']);

        $this->actingAs($staff);
        DB::enableQueryLog();
        try {
            $counts = $this->getJson(self::ENDPOINT.'?status=completed&per_page=1');
            $counts->assertOk()->assertExactJson(['data' => ['orders' => 5, 'contacts' => 5]]);
            $this->assertTrue($counts->headers->hasCacheControlDirective('private'));
            $this->assertTrue($counts->headers->hasCacheControlDirective('no-store'));
            $this->assertDomainQueries(['orders', 'contact_requests']);

            DB::flushQueryLog();
            $ordersList = $this->getJson('/api/v1/admin/orders?status=new&per_page=5')->assertOk();
            $contactsList = $this->getJson('/api/v1/admin/contact-requests?status=new&per_page=5')->assertOk();
            $listBytes = strlen($ordersList->getContent()) + strlen($contactsList->getContent());
            $this->assertLessThan($listBytes, strlen($counts->getContent()));
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }

        $closedOrder->update(['status' => 'new']);
        $this->getJson(self::ENDPOINT)
            ->assertOk()->assertExactJson(['data' => ['orders' => 6, 'contacts' => 5]]);
    }

    public function test_uses_separate_read_permissions_and_returns_zero_for_an_empty_queue(): void
    {
        foreach (['orders' => 'orders', 'contacts' => 'contact_requests'] as $key => $table) {
            $this->actingAs($this->staffWithPermissions($key.'.view'));
            DB::enableQueryLog();
            try {
                $this->getJson(self::ENDPOINT)
                    ->assertOk()->assertExactJson(['data' => [$key => 0]]);
                $this->assertDomainQueries([$table]);
            } finally {
                DB::disableQueryLog();
                DB::flushQueryLog();
            }
        }
    }

    public function test_rejects_guests_and_staff_without_list_read_permissions(): void
    {
        $this->getJson(self::ENDPOINT)->assertUnauthorized();
        $this->actingAs($this->staffWithPermissions('orders.manage', 'contacts.manage'));
        DB::enableQueryLog();
        try {
            $this->getJson(self::ENDPOINT)->assertForbidden();
            $this->assertDomainQueries([]);
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }

    /** @param list<string> $expectedTables */
    private function assertDomainQueries(array $expectedTables): void
    {
        $tables = [];
        foreach (DB::getQueryLog() as $query) {
            if (preg_match('/\bfrom\s+"(orders|contact_requests|order_items)"/i', $query['query'], $match) === 1) {
                $tables[] = $match[1];
                $this->assertMatchesRegularExpression('/^select count\(\*\)/i', $query['query']);
            }
        }

        $this->assertEqualsCanonicalizing($expectedTables, $tables);
    }

    private function staffWithPermissions(string ...$codes): User
    {
        $role = Role::factory()->create();
        foreach ($codes as $code) {
            $permission = Permission::query()->firstOrCreate(['code' => $code], ['name' => $code]);
            $role->permissions()->attach($permission);
        }
        $user = User::factory()->create();
        $user->roles()->attach($role);

        return $user;
    }
}
