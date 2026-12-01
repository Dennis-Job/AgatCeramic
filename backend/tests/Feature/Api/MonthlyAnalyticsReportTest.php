<?php

namespace Tests\Feature\Api;

use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\Role;
use App\Models\User;
use Carbon\CarbonImmutable;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MonthlyAnalyticsReportTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/analytics/monthly-report';

    public function test_report_includes_all_moscow_days_and_groups_orders_and_sales_by_their_own_dates(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2024-02-14T12:00:00Z'));
        Order::factory()->create([
            'created_at' => '2024-01-30 10:00:00',
            'paid_at' => '2024-01-31 20:59:59',
            'payment_status' => PaymentStatus::Paid,
            'payment_amount' => '999.00',
        ]);
        Order::factory()->create([
            'created_at' => '2024-01-31 20:59:59',
            'paid_at' => '2024-01-31 21:00:00',
            'payment_status' => PaymentStatus::Paid,
            'payment_amount' => '0.10',
        ]);
        Order::factory()->create([
            'created_at' => '2024-01-31 21:00:00',
            'paid_at' => '2024-02-01 20:59:59',
            'payment_status' => PaymentStatus::Paid,
            'payment_amount' => '0.20',
        ]);
        Order::factory()->create([
            'created_at' => '2024-02-01 20:59:59',
            'paid_at' => '2024-02-29 21:00:00',
            'payment_status' => PaymentStatus::Paid,
            'payment_amount' => '999.00',
            'status' => 'processing',
        ]);
        Order::factory()->create([
            'created_at' => '2024-02-01 21:00:00',
            'paid_at' => '2024-02-29 20:59:59',
            'payment_status' => PaymentStatus::Paid,
            'payment_amount' => '12.95',
            'status' => 'completed',
            'completed_at' => '2024-03-01 10:00:00',
        ]);
        Order::factory()->create([
            'created_at' => '2024-02-29 20:59:59',
            'paid_at' => '2024-02-29 20:59:59',
            'payment_status' => PaymentStatus::Refunded,
            'payment_amount' => '999.00',
            'status' => 'cancelled',
        ]);
        Order::factory()->create(['created_at' => '2024-02-29 21:00:00']);

        $emptyOrders = ['total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0];
        $emptySales = ['paid_orders' => 0, 'paid_amount' => '0.00'];
        $days = [];
        for ($day = 1; $day <= 29; $day++) {
            $days[] = ['date' => sprintf('2024-02-%02d', $day), 'orders' => $emptyOrders, 'paid_sales' => $emptySales];
        }
        $days[0]['orders'] = ['total' => 2, 'new' => 1, 'completed' => 0, 'cancelled' => 0];
        $days[0]['paid_sales'] = ['paid_orders' => 2, 'paid_amount' => '0.30'];
        $days[1]['orders'] = ['total' => 1, 'new' => 0, 'completed' => 1, 'cancelled' => 0];
        $days[28]['orders'] = ['total' => 1, 'new' => 0, 'completed' => 0, 'cancelled' => 1];
        $days[28]['paid_sales'] = ['paid_orders' => 1, 'paid_amount' => '12.95'];

        $this->getJson(self::URL.'?month=2024-02')->assertOk()->assertExactJson(['data' => [
            'month' => '2024-02',
            'timezone' => 'Europe/Moscow',
            'start_date' => '2024-02-01',
            'end_date' => '2024-02-29',
            'orders' => ['total' => 4, 'new' => 1, 'completed' => 1, 'cancelled' => 1],
            'paid_sales' => ['paid_orders' => 3, 'paid_amount' => '13.25'],
            'days' => $days,
        ]]);
    }

    public function test_postgres_preserves_cents_in_daily_and_monthly_totals_above_the_single_payment_limit(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Requires PostgreSQL exact numeric storage.');
        }

        $this->actingAs($this->userWithRole('analyst'));
        foreach ([
            ['2024-02-01 10:00:00', '999999999999999999.99'],
            ['2024-02-01 12:00:00', '999999999999999999.98'],
            ['2024-02-02 10:00:00', '0.04'],
        ] as [$paidAt, $paymentAmount]) {
            Order::factory()->create([
                'created_at' => '2024-01-05 13:15:00',
                'payment_status' => PaymentStatus::Paid,
                'paid_at' => $paidAt,
                'payment_amount' => $paymentAmount,
                'total_amount' => $paymentAmount,
            ]);
        }

        $this->getJson(self::URL.'?month=2024-02')->assertOk()
            ->assertJsonPath('data.days.0.paid_sales', ['paid_orders' => 2, 'paid_amount' => '1999999999999999999.97'])
            ->assertJsonPath('data.paid_sales', ['paid_orders' => 3, 'paid_amount' => '2000000000000000000.01'])
            ->assertJsonPath('data.orders.total', 0);
    }

    public function test_month_is_required_and_invalid_calendar_months_are_rejected(): void
    {
        $this->actingAs($this->userWithRole('analyst'));

        foreach (['', '?month=', '?month=2026-2', '?month=2026-02-01', '?month=2026-00', '?month=2026-13', '?month=1899-12', '?month=9999-01', '?month[]=2026-02'] as $query) {
            $this->getJson(self::URL.$query)->assertUnprocessable()
                ->assertJsonPath('error.code', 'validation_failed')
                ->assertJsonStructure(['error' => ['details' => ['month']]]);
        }
    }

    public function test_report_accepts_both_supported_month_limits_and_returns_empty_totals(): void
    {
        $this->actingAs($this->userWithRole('analyst'));

        foreach (['1900-01', '9998-12'] as $month) {
            $this->getJson(self::URL.'?month='.$month)->assertOk()
                ->assertJsonPath('data.month', $month)
                ->assertJsonPath('data.start_date', $month.'-01')
                ->assertJsonPath('data.end_date', $month.'-31')
                ->assertJsonPath('data.orders', ['total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0])
                ->assertJsonPath('data.paid_sales', ['paid_orders' => 0, 'paid_amount' => '0.00'])
                ->assertJsonCount(31, 'data.days');
        }
    }

    public function test_report_requires_analytics_permission_before_validating_the_month(): void
    {
        $this->getJson(self::URL.'?month=2024-02')->assertUnauthorized()
            ->assertJsonPath('error.code', 'unauthenticated');

        $this->actingAs($this->userWithRole('order-manager'));
        $this->getJson(self::URL.'?month=2024-02')->assertForbidden()
            ->assertJsonPath('error.code', 'forbidden');
        $this->getJson(self::URL)->assertForbidden();
    }

    private function userWithRole(string $slug): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
