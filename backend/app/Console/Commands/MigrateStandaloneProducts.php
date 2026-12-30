<?php

namespace App\Console\Commands;

use App\Services\StandaloneProductMigrationService;
use Illuminate\Console\Command;

class MigrateStandaloneProducts extends Command
{
    protected $signature = 'catalog:migrate-standalone-products {--apply : Persist conversion} {--finalize : Remove verified converted legacy variant rows}';

    protected $description = 'Preview or convert legacy product variants into standalone sellable products.';

    public function handle(StandaloneProductMigrationService $migration): int
    {
        $successful = $migration->run(
            (bool) $this->option('apply'),
            (bool) $this->option('finalize'),
            function (string $level, string $message): void {
                match ($level) {
                    'info' => $this->info($message),
                    'warning' => $this->warn($message),
                    'error' => $this->error($message),
                    default => $this->line($message),
                };
            },
        );

        return $successful ? self::SUCCESS : self::FAILURE;
    }
}
