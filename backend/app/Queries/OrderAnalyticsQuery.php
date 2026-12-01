<?php

namespace App\Queries;

use App\Enums\OrderAnalyticsPeriod;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * @phpstan-type OrderCounts array{total: int, new: int, completed: int, cancelled: int}
 * @phpstan-type OrderDay array{date: string, total: int, new: int, completed: int, cancelled: int}
 */
class OrderAnalyticsQuery
{
    private const TIMEZONE = 'Europe/Moscow';

    private const ZERO_COUNTS = ['total' => 0, 'new' => 0, 'completed' => 0, 'cancelled' => 0];

    /** @return array{period: string, timezone: string, start_date: string, end_date: string, totals: OrderCounts, days: list<OrderDay>} */
    public function forPeriod(OrderAnalyticsPeriod $period): array
    {
        $today = CarbonImmutable::today(self::TIMEZONE);
        $start = match ($period) {
            OrderAnalyticsPeriod::Day => $today,
            OrderAnalyticsPeriod::Week => $today->startOfWeek(CarbonInterface::MONDAY),
            OrderAnalyticsPeriod::Month => $today->startOfMonth(),
        };

        $days = [];
        $dayEnds = [];
        $day = $start;
        do {
            $days[] = ['date' => $day->toDateString(), ...self::ZERO_COUNTS];
            $day = $day->addDay();
            $dayEnds[] = $day->utc();
        } while ($day <= $today);

        $totals = self::ZERO_COUNTS;
        foreach ($this->countsByDay($start->utc(), $dayEnds) as $group) {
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
            'period' => $period->value,
            'timezone' => self::TIMEZONE,
            'start_date' => $start->toDateString(),
            'end_date' => $today->toDateString(),
            'totals' => $totals,
            'days' => $days,
        ];
    }

    /**
     * @param  non-empty-list<CarbonImmutable>  $dayEnds
     * @return Collection<int, object{day_index: int|numeric-string, total: int|numeric-string, new: int|numeric-string, completed: int|numeric-string, cancelled: int|numeric-string}>
     */
    private function countsByDay(CarbonImmutable $start, array $dayEnds): Collection
    {
        // Compare UTC boundaries so PostgreSQL and SQLite use the same local dates and indexable range.
        $dayIndex = 'CASE';
        $bindings = [];
        foreach ($dayEnds as $index => $dayEnd) {
            $dayIndex .= ' WHEN created_at < ? THEN CAST(? AS INTEGER)';
            $bindings[] = $dayEnd;
            $bindings[] = $index;
        }

        /** @var Collection<int, object{day_index: int|numeric-string, total: int|numeric-string, new: int|numeric-string, completed: int|numeric-string, cancelled: int|numeric-string}> $groups */
        $groups = Order::query()
            ->where('created_at', '>=', $start)
            ->where('created_at', '<', $dayEnds[array_key_last($dayEnds)])
            ->selectRaw($dayIndex.' END AS day_index', $bindings)
            ->selectRaw("COUNT(*) AS total,
                SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS new,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled")
            ->groupBy('day_index')->toBase()->get();

        return $groups;
    }
}
