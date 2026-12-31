<?php

use App\Services\ProductPriceStatusWorkbookReader;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Validation\ValidationException;

// Run in a bounded child with an isolated sys_temp_dir; shutdown and GC must not hide leaks.
require $argv[1].'/vendor/autoload.php';
$app = require $argv[1].'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
restore_exception_handler();
gc_disable();
$reader = $app->make(ProductPriceStatusWorkbookReader::class);
$files = new Filesystem;

foreach ([[$argv[2], $argv[3], (int) $argv[4]], [$argv[2], $argv[3], (int) $argv[4]], [$argv[5], 'success', 3]] as [$path, $expectedOutcome, $priceRow]) {
    try {
        $entries = $reader->read($path);
        $expected = [
            ['sheet' => 'Цены', 'row' => $priceRow, 'sku' => '0000123', 'updates' => ['price' => 80, 'old_price' => 120], 'values' => ['0000123', 80, 120]],
            ['sheet' => 'Активность', 'row' => 3, 'sku' => '0000123', 'updates' => ['is_active' => 'Нет'], 'values' => ['0000123', 'Нет']],
            ['sheet' => 'Распродажа', 'row' => 3, 'sku' => '0000123', 'updates' => ['is_on_sale' => 'Да'], 'values' => ['0000123', 'Да']],
        ];
        if ($entries !== $expected) {
            throw new RuntimeException('Workbook values or physical rows changed.');
        }
        $outcome = 'success';
    } catch (ValidationException $exception) {
        $outcome = $exception->errors()['file'][0];
    }
    if ($outcome !== $expectedOutcome) {
        throw new RuntimeException('Unexpected outcome: '.$outcome);
    }
    $cache = sys_get_temp_dir();
    if (array_map('basename', $files->directories($cache)) !== ['sharedstrings-foreign']
        || count($files->allFiles($cache)) !== 1
        || $files->get($cache.'/sharedstrings-foreign/keep') !== 'foreign cache') {
        throw new RuntimeException('Reader leaked cache or removed foreign files.');
    }
    // POSIX permits unlinking open files. Check its handles too; Windows checks the lock below.
    foreach (glob('/proc/self/fd/*') ?: [] as $descriptor) {
        if (@readlink($descriptor) === realpath($path)) {
            throw new RuntimeException('Source workbook still has an open handle.');
        }
    }
    if (! rename($path, $path.'.moved') || ! rename($path.'.moved', $path)) {
        throw new RuntimeException('Source workbook cannot be renamed.');
    }
}
if (! unlink($argv[2]) || ! unlink($argv[5])) {
    throw new RuntimeException('Source workbook is still locked.');
}
echo 'released';
