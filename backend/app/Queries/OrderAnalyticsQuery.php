<?php

namespace App\Queries;

use App\Enums\OrderAnalyticsPeriod;
use Illuminate\Support\Collection;

/**
 * @phpstan-type OrderCounts array{total: int, new: int, completed: int, cancelled: int}
 * @phpstan-type OrderDay array{date: string, total: int, new: int, completed: int, cancelled: int}
 */
class OrderAnalyticsQuery
{
    private const ZERO_COUNTS = ['total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0];

    /** @return array{period: string, timezone: string, start_date: string, end_date: string, totals: OrderCounts, days: list<OrderDay>} */
    public function forPeriod(OrderAnalyticsPeriod $period): array
    {
        $calendar = OrderAnalyticsCalendar::forPeriod($period);
        $summary = $this->forCalendar($calendar);

        return [
            'period' => $period->value,
            ...$calendar->metadata(),
            'totals' => $summary['totals'],
            'days' => array_map(
                static fn (string $date, array $counts): array => ['date' => $date, ...$counts],
                $calendar->dates,
                $summary['days'],
            ),
        ];
    }

    /** @return array{totals: OrderCounts, days: non-empty-list<OrderCounts>} */
    public function forCalendar(OrderAnalyticsCalendar $calendar): array
    {
        $days = array_fill(0, count($calendar->dates), self::ZERO_COUNTS);
        $totals = self::ZERO_COUNTS;
        foreach ($this->countsByDay($calendar) as $group) {
            $counts = [
                'total' => (int) $group->total,
                'new' => (int) $group->new,
                'completed' => (int) $group->completed,
                'cancelled' => (int) $group->cancelled,
            ];
            $days[(int) $group->day_index] = $counts;
            foreach ($counts as $metric => $count) {
                $totals[$metric] += $count;
            }
        }

        return [
            'totals' => $totals,
            'days' => $days,
        ];
    }

    /**
     * @return Collection<int, object{day_index: int|numeric-string, total: int|numeric-string, new: int|numeric-string, completed: int|numeric-string, cancelled: int|numeric-string}>
     */
    private function countsByDay(OrderAnalyticsCalendar $calendar): Collection
    {
        /** @var Collection<int, object{day_index: int|numeric-string, total: int|numeric-string, new: int|numeric-string, completed: int|numeric-string, cancelled: int|numeric-string}> $groups */
        $groups = $calendar->groupedOrders('created_at')
            ->selectRaw("COUNT(*) AS total,
                SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS new,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled")
            ->toBase()->get();

        return $groups;
    }
}
