<?php

namespace App\Queries;

use App\Enums\OrderAnalyticsPeriod;
use App\Enums\PaymentStatus;
use Brick\Math\BigDecimal;
use Illuminate\Database\Query\Grammars\SQLiteGrammar;

/**
 * @phpstan-type SalesTotals array{paid_orders: int, paid_amount: string}
 * @phpstan-type SalesDay array{date: string, paid_orders: int, paid_amount: string}
 */
class PaidSalesAnalyticsQuery
{
    /** @return array{period: string, timezone: string, start_date: string, end_date: string, totals: SalesTotals, days: list<SalesDay>} */
    public function forPeriod(OrderAnalyticsPeriod $period): array
    {
        $calendar = OrderAnalyticsCalendar::forPeriod($period);
        $summary = $this->forCalendar($calendar);

        return [
            'period' => $period->value,
            ...$calendar->metadata(),
            'totals' => $summary['totals'],
            'days' => array_map(
                static fn (string $date, array $sales): array => ['date' => $date, ...$sales],
                $calendar->dates,
                $summary['days'],
            ),
        ];
    }

    /** @return array{totals: SalesTotals, days: list<SalesTotals>} */
    public function forCalendar(OrderAnalyticsCalendar $calendar): array
    {
        $daily = $this->paidSalesByDay($calendar);
        $days = [];
        $paidOrders = 0;
        $paidAmount = BigDecimal::zero();
        foreach (array_keys($calendar->dates) as $index) {
            $day = $daily[$index] ?? ['paid_orders' => 0, 'paid_amount' => '0.00'];
            $days[] = $day;
            $paidOrders += $day['paid_orders'];
            $paidAmount = $paidAmount->plus($day['paid_amount']);
        }

        return [
            'totals' => ['paid_orders' => $paidOrders, 'paid_amount' => (string) $paidAmount->toScale(2)],
            'days' => $days,
        ];
    }

    /** @return array<int, SalesTotals> */
    private function paidSalesByDay(OrderAnalyticsCalendar $calendar): array
    {
        $query = $calendar->groupedOrders('paid_at')
            ->where('payment_status', PaymentStatus::Paid)
            ->whereNotNull('payment_amount')
            ->selectRaw('COUNT(*) AS paid_orders')
            ->toBase();

        $sqlite = $query->getGrammar() instanceof SQLiteGrammar;
        if ($sqlite) {
            // SQLite stores decimals with numeric affinity. Aggregate fixed-scale values
            // in PHP to avoid accumulating floating-point errors or overflowing integer cents.
            $query->groupBy('payment_amount')->selectRaw("printf('%.2f', payment_amount) AS amount");
        } else {
            $query->selectRaw('CAST(SUM(payment_amount) AS TEXT) AS amount');
        }

        $days = [];
        /** @var iterable<object{day_index: int|numeric-string, paid_orders: int|numeric-string, amount: numeric-string}> $rows */
        $rows = $query->cursor();
        foreach ($rows as $row) {
            $index = (int) $row->day_index;
            $count = (int) $row->paid_orders;
            $previous = $days[$index] ?? ['paid_orders' => 0, 'paid_amount' => '0.00'];
            $amount = BigDecimal::of($row->amount);
            $days[$index] = [
                'paid_orders' => $previous['paid_orders'] + $count,
                'paid_amount' => (string) $amount->multipliedBy($sqlite ? $count : 1)
                    ->plus($previous['paid_amount'])->toScale(2),
            ];
        }

        return $days;
    }
}
