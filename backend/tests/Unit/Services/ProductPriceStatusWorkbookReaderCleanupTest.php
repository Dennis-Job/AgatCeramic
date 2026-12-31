<?php

namespace Tests\Unit\Services;

use Illuminate\Filesystem\Filesystem;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Process\Process;
use ZipArchive;

class ProductPriceStatusWorkbookReaderCleanupTest extends TestCase
{
    #[DataProvider('workbooks')]
    public function test_reader_releases_source_and_own_cache_without_gc(string $scenario, string $expected, int $priceRow = 3): void
    {
        $directory = sys_get_temp_dir().'/agat-price-status-test-'.bin2hex(random_bytes(8));
        $files = new Filesystem;
        $files->makeDirectory($directory.'/cache/sharedstrings-foreign', 0700, true);
        $files->put($directory.'/cache/sharedstrings-foreign/keep', 'foreign cache');
        $path = $directory.'/prices.xlsx';
        $recovery = $directory.'/recovery.xlsx';

        try {
            $this->createWorkbook($path, $scenario);
            $this->createWorkbook($recovery, 'success');
            $process = new Process([
                PHP_BINARY, '-d', 'memory_limit=128M', '-d', 'sys_temp_dir="'.$directory.'/cache"',
                dirname(__DIR__, 2).'/Support/price_status_reader_cleanup.php', dirname(__DIR__, 3), $path, $expected, (string) $priceRow, $recovery,
            ]);
            $process->mustRun();
            $this->assertSame('released', $process->getOutput());
            $this->assertFileDoesNotExist($path);
            $this->assertFileDoesNotExist($recovery);
        } finally {
            $files->deleteDirectory($directory);
        }
    }

    public static function workbooks(): iterable
    {
        $corrupt = 'Не удалось прочитать XLSX-файл. Проверьте, что он не повреждён.';
        yield 'successful disk cache read' => ['success', 'success'];
        yield 'last allowed physical row' => ['row boundary', 'success', 5001];
        foreach (['Цены', 'Активность', 'Распродажа'] as $name) {
            yield 'invalid header in '.$name => [$name, "Лист «{$name}»: не изменяйте заголовки шаблона."];
        }
        yield 'failure before opening ZIP' => ['corrupt', $corrupt];
        yield 'partial open after caching strings' => ['no sheets', $corrupt];
        yield 'missing sheet XML' => ['missing sheet', $corrupt];
        yield 'physical row limit' => ['row limit', 'Лист «Цены» поддерживает максимум 5000 строк.'];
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
            foreach ([
                'Цены' => [['SKU *', 'Цена *', 'Старая цена'], ['0000123', 80, 120]],
                'Активность' => [['SKU *', 'Активность *'], ['0000123', 'Нет']],
                'Распродажа' => [['SKU *', 'Распродажа *'], ['0000123', 'Да']],
            ] as $name => [$headers, $values]) {
                if ($name !== 'Цены') {
                    $writer->addNewSheetAndMakeItCurrent();
                }
                $writer->getCurrentSheet()->setName($name);
                $writer->addRow(Row::fromValues($scenario === $name ? ['invalid header'] : $headers));
                $writer->addRow(Row::fromValues([]));
                $writer->addRow(Row::fromValues($values));
            }
        } finally {
            $writer->close();
        }

        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path));
        try {
            $strings = $zip->getFromName('xl/sharedStrings.xml');
            $this->assertIsString($strings);
            // With a 128 MB child process, this count selects OpenSpout's real disk cache.
            $this->assertTrue($zip->addFromString('xl/sharedStrings.xml', preg_replace('/uniqueCount="\d+"/', 'uniqueCount="100000"', $strings)));
            if ($scenario === 'no sheets') {
                $this->assertTrue($zip->addFromString('xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>'));
            } elseif ($scenario === 'missing sheet') {
                $this->assertTrue($zip->deleteName('xl/worksheets/sheet1.xml'));
            } elseif (in_array($scenario, ['row boundary', 'row limit'], true)) {
                $sheet = $zip->getFromName('xl/worksheets/sheet1.xml');
                $this->assertIsString($sheet);
                $this->assertTrue($zip->addFromString('xl/worksheets/sheet1.xml', str_replace('r="3"', $scenario === 'row boundary' ? 'r="5001"' : 'r="5002"', $sheet)));
            }
        } finally {
            $zip->close();
        }
    }
}
