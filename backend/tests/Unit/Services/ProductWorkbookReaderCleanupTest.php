<?php

namespace Tests\Unit\Services;

use App\Support\ProductWorkbookSchema;
use Illuminate\Filesystem\Filesystem;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;
use ZipArchive;

class ProductWorkbookReaderCleanupTest extends TestCase
{
    #[DataProvider('workbooks')]
    public function test_reader_releases_source_and_own_cache_before_process_exit(string $scenario, string $expected): void
    {
        $directory = sys_get_temp_dir().'/agat-workbook-test-'.bin2hex(random_bytes(8));
        $files = new Filesystem;
        $files->makeDirectory($directory.'/cache/sharedstrings-foreign', 0700, true);
        $files->put($directory.'/cache/sharedstrings-foreign/keep', 'foreign cache');
        $path = $directory.'/products.xlsx';

        try {
            $this->createWorkbook($path, $scenario);
            // A bounded runtime forces disk caching. Check cleanup while it is still alive,
            // with GC disabled, so process shutdown cannot hide leaked handles or files.
            $script = <<<'PHP'
require $argv[1].'/vendor/autoload.php';
$app = require $argv[1].'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
gc_disable();
$reader = $app->make(App\Services\ProductWorkbookReader::class);
for ($attempt = 0; $attempt < 2; $attempt++) {
    try {
        $book = $reader->read($argv[2]);
        if ($book['rows'][0]['values'][0] !== 'cached value' || $book['rows'][0]['row'] !== 2) {
            throw new RuntimeException('Workbook values changed.');
        }
        $outcome = 'success';
    } catch (Illuminate\Validation\ValidationException $exception) {
        $outcome = $exception->errors()['file'][0];
    }
    if ($outcome !== $argv[3]) {
        throw new RuntimeException('Unexpected outcome: '.$outcome);
    }
    $files = new Illuminate\Filesystem\Filesystem;
    $cache = sys_get_temp_dir();
    if (array_map('basename', $files->directories($cache)) !== ['sharedstrings-foreign']
        || count($files->allFiles($cache)) !== 1
        || $files->get($cache.'/sharedstrings-foreign/keep') !== 'foreign cache') {
        throw new RuntimeException('Reader leaked cache or removed foreign files.');
    }
}
if (!unlink($argv[2])) {
    throw new RuntimeException('Source workbook is still locked.');
}
echo 'released';
PHP;
            $process = new Process([PHP_BINARY, '-d', 'memory_limit=128M', '-d', 'sys_temp_dir="'.$directory.'/cache"', '-r', $script, dirname(__DIR__, 3), $path, $expected]);
            $process->mustRun();
            $this->assertSame('released', $process->getOutput());
            $this->assertFileDoesNotExist($path);
        } finally {
            $files->deleteDirectory($directory);
        }
    }

    public static function workbooks(): iterable
    {
        $corrupt = 'Не удалось прочитать XLSX-файл. Проверьте, что файл не повреждён.';
        yield 'successful disk cache read' => ['success', 'success'];
        yield 'validation after opening' => ['validation', 'Заголовки XLSX не должны повторяться.'];
        yield 'failure before opening ZIP' => ['corrupt', $corrupt];
        yield 'partial open after caching strings' => ['no sheets', $corrupt];
        yield 'failure while reading a sheet' => ['missing sheet', $corrupt];
    }

    private function createWorkbook(string $path, string $scenario): void
    {
        if ($scenario === 'corrupt') {
            file_put_contents($path, 'not a ZIP file');

            return;
        }

        $options = new Options;
        $options->SHOULD_USE_INLINE_STRINGS = false;
        $writer = new Writer($options);
        $writer->openToFile($path);
        try {
            $writer->addRow(Row::fromValues($scenario === 'validation' ? ['sku', 'sku'] : ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS));
            $writer->addRow(Row::fromValues(['cached value']));
        } finally {
            $writer->close();
        }

        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path));
        try {
            $strings = $zip->getFromName('xl/sharedStrings.xml');
            $this->assertIsString($strings);
            $this->assertTrue($zip->addFromString('xl/sharedStrings.xml', preg_replace('/uniqueCount="\d+"/', 'uniqueCount="100000"', $strings)));
            if ($scenario === 'no sheets') {
                $this->assertTrue($zip->addFromString('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>'));
            } elseif ($scenario === 'missing sheet') {
                $this->assertTrue($zip->deleteName('xl/worksheets/sheet1.xml'));
            }
        } finally {
            $zip->close();
        }
    }
}
