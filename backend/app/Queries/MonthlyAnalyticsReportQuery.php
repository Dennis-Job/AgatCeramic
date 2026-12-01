<?php

namespace App\Queries;

/**
 * @phpstan-import-type OrderCounts from OrderAnalyticsQuery
 * @phpstan-import-type SalesTotals from PaidSalesAnalyticsQuery
 *
 * @phpstan-type ReportDay array{date: string, orders: OrderCounts, paid_sales: SalesTotals}
 */
class MonthlyAnalyticsReportQuery
{
    public function __construct(
        private readonly OrderAnalyticsQuery $orders,
        private readonly PaidSalesAnalyticsQuery $paidSales,
    ) {}

    /**
     * @return array{month: string, timezone: string, start_date: string, end_date: string, orders: OrderCounts, paid_sales: SalesTotals, days: list<ReportDay>}
     */
    public function forMonth(string $month): array
    {
        $calendar = OrderAnalyticsCalendar::forMonth($month);
        $orders = $this->orders->forCalendar($calendar);
        $paidSales = $this->paidSales->forCalendar($calendar);

        $days = [];
        foreach ($calendar->dates as $index => $date) {
            $days[] = [
                'date' => $date,
                'orders' => $orders['days'][$index],
                'paid_sales' => $paidSales['days'][$index],
            ];
        }

        return [
            'month' => $month,
            ...$calendar->metadata(),
            'orders' => $orders['totals'],
            'paid_sales' => $paidSales['totals'],
            'days' => $days,
        ];
    }
}
