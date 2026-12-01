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
        $days = array_map(fn (string $date): array => ['date' => $date, ...self::ZERO_COUNTS], $calendar->dates);

        $totals = self::ZERO_COUNTS;
        foreach ($this->countsByDay($calendar) as $group) {
            $counts = [
                'total' => (int) $group->total,
                'new' => (int) $group->new,
                'completed' => (int) $group->completed,
                'cancelled' => (int) $group->cancelled,
            ];
            $index = (int) $group->day_index;
            $days[$index] = ['date' => $days[$index]['date'], ...$counts];
            foreach ($counts as $metric => $count) {
                $totals[$metric] += $count;
            }
        }

        return [
            ...$calendar->metadata(),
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
