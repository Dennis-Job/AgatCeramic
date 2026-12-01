<?php

namespace Tests\Feature\Api;

use App\Models\Order;
use App\Models\Role;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrderAnalyticsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/analytics/orders';

    public function test_week_uses_moscow_creation_dates_and_counts_current_statuses(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2026-10-27 21:00:00', 'UTC'));

        Order::factory()->create(['created_at' => '2026-10-25 20:59:59']);
        Order::factory()->create(['created_at' => '2026-10-25 21:00:00']);
        Order::factory()->create(['created_at' => '2026-10-26 20:59:59', 'status' => 'processing']);
        Order::factory()->create([
            'created_at' => '2026-10-27 21:00:00',
            'completed_at' => '2026-10-30 12:00:00',
            'status' => 'completed',
        ]);
        Order::factory()->create(['created_at' => '2026-10-28 20:59:59', 'status' => 'cancelled']);
        Order::factory()->create(['created_at' => '2026-10-28 21:00:00']);

        $this->getJson(self::URL.'?period=week')->assertOk()->assertExactJson(['data' => [
            'period' => 'week',
            'timezone' => 'Europe/Moscow',
            'start_date' => '2026-10-26',
            'end_date' => '2026-10-28',
            'totals' => ['total' => 4, 'new' => 1, 'completed' => 1, 'cancelled' => 1],
            'days' => [
                ['date' => '2026-10-26', 'total' => 2, 'new' => 1, 'completed' => 0, 'cancelled' => 0],
                ['date' => '2026-10-27', 'total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0],
                ['date' => '2026-10-28', 'total' => 2, 'new' => 0, 'completed' => 1, 'cancelled' => 1],
            ],
        ]]);
    }

    public function test_day_starts_at_moscow_midnight_and_reflects_saved_status_changes(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2026-11-30 21:00:00', 'UTC'));
        Order::factory()->create(['created_at' => '2026-11-30 20:59:59']);
        $order = Order::factory()->create(['created_at' => '2026-11-30 21:00:00']);

        $this->getJson(self::URL.'?period=day')->assertOk()
            ->assertJsonPath('data.start_date', '2026-12-01')
            ->assertJsonPath('data.end_date', '2026-12-01')
            ->assertJsonPath('data.totals', ['total' => 1, 'new' => 1, 'completed' => 0, 'cancelled' => 0])
            ->assertJsonCount(1, 'data.days');

        $order->update(['status' => 'completed']);

        $this->getJson(self::URL.'?period=day')->assertOk()
            ->assertJsonPath('data.totals', ['total' => 1, 'new' => 0, 'completed' => 1, 'cancelled' => 0]);
    }

    public function test_default_month_fills_dates_only_through_today_and_accepts_explicit_month(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2024-02-28 21:00:00', 'UTC'));

        $implicit = $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.period', 'month')
            ->assertJsonPath('data.start_date', '2024-02-01')
            ->assertJsonPath('data.end_date', '2024-02-29')
            ->assertJsonPath('data.totals', ['total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0])
            ->assertJsonPath('data.days.28', ['date' => '2024-02-29', 'total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0])
            ->assertJsonCount(29, 'data.days');

        $this->getJson(self::URL.'?period=month')->assertOk()->assertExactJson($implicit->json());
    }

    public function test_unsupported_and_non_scalar_periods_are_rejected(): void
    {
        $this->actingAs($this->userWithRole('analyst'));

        foreach (['?period=year', '?period=', '?period[]=day'] as $query) {
            $this->getJson(self::URL.$query)->assertUnprocessable()
                ->assertJsonPath('error.code', 'validation_failed');
        }
    }

    public function test_analytics_permission_is_independent_of_order_workspace_access(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($this->userWithRole('order-manager'));
        $this->getJson('/api/v1/admin/orders')->assertOk();
        $this->getJson(self::URL)->assertForbidden();
        $this->getJson(self::URL.'?period=year')->assertForbidden();

        $this->actingAs($this->userWithRole('analyst'));
        $this->getJson('/api/v1/admin/orders')->assertForbidden();
        $this->getJson(self::URL)->assertOk();
    }

    private function userWithRole(string $slug): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
