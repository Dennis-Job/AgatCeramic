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

class PaidSalesAnalyticsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/admin/analytics/paid-sales';

    public function test_month_counts_only_current_full_payments_by_moscow_payment_date(): void
    {
        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2026-02-02T10:00:00Z'));
        $this->payment('2026-01-31 20:59:59', '4000.00');
        $this->payment('2026-01-31 21:00:00', '0.10');
        $this->payment('2026-02-01 20:59:59', '0.20', status: 'cancelled');
        $this->payment('2026-02-01 21:00:00', '15.95');
        $this->payment('2026-02-02 21:00:00', '4000.00');

        foreach (PaymentStatus::cases() as $paymentStatus) {
            if ($paymentStatus !== PaymentStatus::Paid) {
                $this->payment('2026-02-02 09:00:00', '5000.00', $paymentStatus);
            }
        }
        $this->payment(null, '8000.00');
        $this->payment('2026-02-02 09:00:00', null);

        $this->getJson(self::URL)->assertOk()->assertExactJson(['data' => [
            'period' => 'month',
            'timezone' => 'Europe/Moscow',
            'start_date' => '2026-02-01',
            'end_date' => '2026-02-02',
            'totals' => ['paid_orders' => 3, 'paid_amount' => '16.25'],
            'days' => [
                ['date' => '2026-02-01', 'paid_orders' => 2, 'paid_amount' => '0.30'],
                ['date' => '2026-02-02', 'paid_orders' => 1, 'paid_amount' => '15.95'],
            ],
        ]]);
    }

    public function test_current_day_updates_after_a_payment_is_registered_or_refunded(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-02-02T10:00:00Z'));
        $manager = $this->userWithRole('order-manager');
        $analyst = $this->userWithRole('analyst');
        $order = Order::factory()->create(['total_amount' => '1250.00']);
        $path = "/api/v1/admin/orders/{$order->id}/payment";
        $payment = [
            'payment_status' => 'paid',
            'payment_amount' => '1250.00',
            'payment_method' => 'Банковский перевод',
            'paid_at' => '2026-02-02T00:05:00+05:00',
        ];

        $this->actingAs($manager)->patchJson($path, $payment)->assertOk()
            ->assertJsonPath('data.paid_at', '2026-02-01T19:05:00+00:00');
        $this->assertDatabaseHas('orders', ['id' => $order->id, 'paid_at' => '2026-02-01 19:05:00']);
        $this->actingAs($analyst)->getJson(self::URL.'?period=day')->assertOk()
            ->assertJsonPath('data.totals', ['paid_orders' => 0, 'paid_amount' => '0.00']);
        $this->actingAs($analyst)->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.days.0', ['date' => '2026-02-01', 'paid_orders' => 1, 'paid_amount' => '1250.00']);

        $this->actingAs($manager)->patchJson($path, [...$payment, 'payment_status' => 'refunded'])->assertOk();
        $this->actingAs($analyst)->getJson(self::URL.'?period=week')->assertOk()
            ->assertJsonPath('data.start_date', '2026-02-02')
            ->assertJsonCount(1, 'data.days');
        $this->actingAs($analyst)->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.days.0', ['date' => '2026-02-01', 'paid_orders' => 0, 'paid_amount' => '0.00']);
    }

    public function test_postgres_totals_preserve_cents_above_the_single_payment_limit(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Requires PostgreSQL exact numeric storage.');
        }

        $this->actingAs($this->userWithRole('analyst'));
        $this->travelTo(CarbonImmutable::parse('2026-02-02T10:00:00Z'));
        $this->payment('2026-02-01 10:00:00', '999999999999999999.99');
        $this->payment('2026-02-01 10:00:00', '999999999999999999.98');
        $this->payment('2026-02-02 09:00:00', '0.04');

        $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('data.days.0.paid_amount', '1999999999999999999.97')
            ->assertJsonPath('data.totals.paid_amount', '2000000000000000000.01');
    }

    public function test_requires_analytics_permission_and_validates_the_period(): void
    {
        $this->getJson(self::URL)->assertUnauthorized();
        $this->actingAs($this->userWithRole('order-manager'))->getJson(self::URL)->assertForbidden();
        $this->actingAs($this->userWithRole('analyst'));
        foreach (['year', ''] as $period) {
            $this->getJson(self::URL.'?period='.$period)->assertUnprocessable();
        }
        $this->getJson(self::URL.'?period[]=day')->assertUnprocessable();
    }

    private function payment(
        ?string $paidAt,
        ?string $amount,
        PaymentStatus $paymentStatus = PaymentStatus::Paid,
        string $status = 'new',
    ): void {
        Order::factory()->create([
            'created_at' => '2026-01-05 13:15:00',
            'paid_at' => $paidAt,
            'status' => $status,
            'payment_status' => $paymentStatus,
            'payment_amount' => $amount,
            'total_amount' => $amount ?? '1000.00',
        ]);
    }

    private function userWithRole(string $slug): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
