<?php

namespace Tests\Feature\Services;

use App\Services\ProductPriceStatusTemplateService;
use DOMDocument;
use DOMXPath;
use Illuminate\Filesystem\Filesystem;
use Symfony\Component\Process\Process;
use Tests\TestCase;
use ZipArchive;

class ProductPriceStatusTemplateServiceTest extends TestCase
{
    public function test_template_preserves_headers_layout_and_boolean_dropdowns_in_both_status_sheets(): void
    {
        $file = app(ProductPriceStatusTemplateService::class)->createTemplate();
        try {
            $this->assertSame('product-price-status-template.xlsx', $file['name']);
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($file['path']));
            try {
                $workbook = $this->xml($zip->getFromName('xl/workbook.xml'));
                $this->assertSame(['Цены', 'Активность', 'Распродажа'], array_map(
                    fn ($sheet) => $sheet->getAttribute('name'),
                    iterator_to_array($workbook->query('//s:sheets/s:sheet')),
                ));
                foreach ([['SKU *', 'Цена *', 'Старая цена'], ['SKU *', 'Активность *'], ['SKU *', 'Распродажа *']] as $index => $headers) {
                    $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet'.($index + 1).'.xml'));
                    $this->assertSame($headers, array_map(fn ($text) => $text->textContent, iterator_to_array($sheet->query('//s:row[@r="1"]/s:c/s:is/s:t'))));
                    $this->assertSame(1.0, $sheet->evaluate('count(//s:sheetData/s:row)'));
                    $this->assertSame('36', $sheet->evaluate('string(//s:row[@r="1"]/@ht)'));
                    $this->assertSame('A2', $sheet->evaluate('string(//s:pane/@topLeftCell)'));
                    $this->assertSame('frozen', $sheet->evaluate('string(//s:pane/@state)'));
                    $this->assertSame('26', $sheet->evaluate('string(//s:col[@min="1"]/@width)'));
                    $this->assertSame('20', $sheet->evaluate('string(//s:col[@min="2"]/@width)'));
                    $this->assertSame($index === 0 ? 0.0 : 1.0, $sheet->evaluate('count(//s:dataValidation)'));
                    if ($index === 0) {
                        continue;
                    }
                    $this->assertSame('1', $sheet->evaluate('string(//s:dataValidations/@count)'));
                    foreach (['type' => 'list', 'allowBlank' => '1', 'showErrorMessage' => '1', 'showInputMessage' => '1', 'sqref' => 'B2:B5001'] as $name => $value) {
                        $this->assertSame($value, $sheet->evaluate('string(//s:dataValidation/@'.$name.')'));
                    }
                    $this->assertSame('"Да,Нет"', $sheet->evaluate('string(//s:dataValidation/s:formula1)'));
                    $this->assertSame(1.0, $sheet->evaluate('count(//s:dataValidations/preceding-sibling::s:sheetData)'));
                    $this->assertSame(1.0, $sheet->evaluate('count(//s:dataValidations/following-sibling::s:legacyDrawing)'));
                }
            } finally {
                $zip->close();
            }
        } finally {
            $this->assertTrue(unlink($file['path']));
        }
    }

    public function test_generation_failure_removes_the_partial_template_and_propagates_the_error(): void
    {
        $directory = sys_get_temp_dir().'/price-status-template-test-'.bin2hex(random_bytes(8));
        mkdir($directory.'/app', 0700, true);
        file_put_contents($directory.'/blocked-temp', 'not a directory');
        // A separate runtime gives OpenSpout an unusable temp directory without changing other tests.
        $script = <<<'PHP'
require $argv[1].'/vendor/autoload.php';
$app = require $argv[1].'/bootstrap/app.php';
$app->useStoragePath($argv[2]);
try {
    $app->make(App\Services\ProductPriceStatusTemplateService::class)->createTemplate();
    exit(1);
} catch (OpenSpout\Common\Exception\InvalidArgumentException) {
    echo 'rejected';
}
PHP;
        try {
            $process = new Process([PHP_BINARY, '-d', 'sys_temp_dir='.$directory.'/blocked-temp', '-r', $script, base_path(), $directory]);
            $process->mustRun();
            $this->assertSame('rejected', $process->getOutput());
            $this->assertSame([], glob($directory.'/app/*'));
        } finally {
            (new Filesystem)->deleteDirectory($directory);
        }
    }

    private function xml(string $source): DOMXPath
    {
        $document = new DOMDocument;
        $this->assertTrue($document->loadXML($source, LIBXML_NONET));
        $xpath = new DOMXPath($document);
        $xpath->registerNamespace('s', 'http://schemas.openxmlformats.org/spreadsheetml/2006/main');

        return $xpath;
    }
}
