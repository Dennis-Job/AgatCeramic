<?php

namespace App\Queries;

use App\Enums\OrderAnalyticsPeriod;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;

final class OrderAnalyticsCalendar
{
    private const TIMEZONE = 'Europe/Moscow';

    /**
     * @param  non-empty-list<string>  $dates
     * @param  non-empty-list<CarbonImmutable>  $dayEnds
     */
    private function __construct(
        private readonly OrderAnalyticsPeriod $period,
        public readonly array $dates,
        private readonly CarbonImmutable $start,
        private readonly array $dayEnds,
    ) {}

    public static function forPeriod(OrderAnalyticsPeriod $period): self
    {
        $today = CarbonImmutable::today(self::TIMEZONE);
        $start = match ($period) {
            OrderAnalyticsPeriod::Day => $today,
            OrderAnalyticsPeriod::Week => $today->startOfWeek(CarbonInterface::MONDAY),
            OrderAnalyticsPeriod::Month => $today->startOfMonth(),
        };

        $dates = [];
        $dayEnds = [];
        $day = $start;
        do {
            $dates[] = $day->toDateString();
            $day = $day->addDay();
            $dayEnds[] = $day->utc();
        } while ($day <= $today);

        return new self($period, $dates, $start->utc(), $dayEnds);
    }

    /** @return array{period: string, timezone: string, start_date: string, end_date: string} */
    public function metadata(): array
    {
        return [
            'period' => $this->period->value,
            'timezone' => self::TIMEZONE,
            'start_date' => $this->dates[0],
            'end_date' => $this->dates[array_key_last($this->dates)],
        ];
    }

    /**
     * @param  'created_at'|'paid_at'  $timestamp
     * @return Builder<Order>
     */
    public function groupedOrders(string $timestamp): Builder
    {
        // Compare UTC boundaries so PostgreSQL and SQLite use the same local dates and indexable range.
        $dayIndex = 'CASE';
        $bindings = [];
        foreach ($this->dayEnds as $index => $dayEnd) {
            $dayIndex .= " WHEN {$timestamp} < ? THEN CAST(? AS INTEGER)";
            $bindings[] = $dayEnd;
            $bindings[] = $index;
        }

        return Order::query()
            ->where($timestamp, '>=', $this->start)
            ->where($timestamp, '<', $this->dayEnds[array_key_last($this->dayEnds)])
            ->selectRaw($dayIndex.' END AS day_index', $bindings)
            ->groupBy('day_index');
    }
}
