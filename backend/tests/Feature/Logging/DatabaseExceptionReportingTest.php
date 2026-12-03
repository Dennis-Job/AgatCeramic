<?php

namespace Tests\Feature\Logging;

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Log;
use PDOException;
use Psr\Log\LoggerInterface;
use Tests\TestCase;

class DatabaseExceptionReportingTest extends TestCase
{
    public function test_query_failure_is_reported_without_sql_or_driver_details(): void
    {
        $driverException = new PDOException('Driver detail: customer address', 23514);
        $driverException->errorInfo = ['23514', 7, 'Driver detail: customer address'];
        $exception = new QueryException('pgsql', 'insert into orders (customer_name) values (?)', ['Test Customer'], $driverException);

        $logger = $this->mock(LoggerInterface::class);
        Log::swap($logger);
        $logger->shouldReceive('error')->once()->with('Database query failed.', [
            'exception_type' => QueryException::class,
            'sqlstate' => '23514',
        ]);

        $this->app->make(ExceptionHandler::class)->report($exception);
    }
}
