<?php

namespace App\Queries;

use App\Enums\OrderAnalyticsPeriod;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use InvalidArgumentException;

final class OrderAnalyticsCalendar
{
    private const TIMEZONE = 'Europe/Moscow';

    /**
     * @param  non-empty-list<string>  $dates
     * @param  non-empty-list<CarbonImmutable>  $dayEnds
     */
    private function __construct(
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

        return self::forDates($start, $today);
    }

    public static function forMonth(string $month): self
    {
        $start = CarbonImmutable::createFromFormat('!Y-m', $month, self::TIMEZONE);
        if ($start === null) {
            throw new InvalidArgumentException('Invalid analytics month.');
        }

        return self::forDates($start, $start->lastOfMonth());
    }

    private static function forDates(CarbonImmutable $start, CarbonImmutable $end): self
    {
        $dates = [];
        $dayEnds = [];
        $day = $start;
        do {
            $dates[] = $day->toDateString();
            $day = $day->addDay()->startOfDay();
            $dayEnds[] = $day->utc();
        } while ($day <= $end);

        return new self($dates, $start->utc(), $dayEnds);
    }

    /** @return array{timezone: string, start_date: string, end_date: string} */
    public function metadata(): array
    {
        return [
            'timezone' => self::TIMEZONE,
            'start_date' => $this->dates[0],
            'end_date' => $this->dates[array_key_last($this->dates)],
        ];
    }

    /**
     * @param  'created_at'|'paid_at'  $timestamp
     * @return Builder<Order>
     */
    public function ordersInRange(string $timestamp): Builder
    {
        return Order::query()
            ->where('orders.'.$timestamp, '>=', $this->start)
            ->where('orders.'.$timestamp, '<', $this->dayEnds[array_key_last($this->dayEnds)]);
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

        return $this->ordersInRange($timestamp)
            ->selectRaw($dayIndex.' END AS day_index', $bindings)
            ->groupBy('day_index');
    }
}
