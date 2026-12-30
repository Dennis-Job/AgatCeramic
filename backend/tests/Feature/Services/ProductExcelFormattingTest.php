<?php

namespace Tests\Feature\Services;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductImport;
use App\Models\User;
use App\Services\ProductExportService;
use App\Services\ProductGroupImportErrorReportService;
use App\Services\ProductGroupImportTemplateService;
use App\Services\ProductImportTemplateService;
use App\Services\ProductPriceStatusErrorReportService;
use App\Services\ProductPriceStatusTemplateService;
use DOMDocument;
use DOMXPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use OpenSpout\Reader\XLSX\Reader;
use Tests\TestCase;
use ZipArchive;

class ProductExcelFormattingTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_six_workbooks_keep_the_same_header_style_and_their_own_heights(): void
    {
        $category = Category::factory()->create();
        $actor = User::factory()->create();
        $import = $this->storedImport($actor);
        $generators = [
            [fn () => app(ProductPriceStatusTemplateService::class)->createTemplate(), [1 => 36, 2 => 36, 3 => 36]],
            [fn () => app(ProductPriceStatusErrorReportService::class)->create($import), [1 => null]],
            [fn () => app(ProductGroupImportTemplateService::class)->createTemplate(), [1 => 36, 2 => 36, 3 => 36]],
            [fn () => app(ProductGroupImportErrorReportService::class)->create($import), [1 => null]],
            [fn () => app(ProductImportTemplateService::class)->create($category), [1 => 45]],
            [fn () => app(ProductExportService::class)->create([], $actor), [1 => 42, 2 => 42, 3 => 42]],
        ];
        foreach ($generators as [$generate, $heights]) {
            $file = $generate();
            try {
                $zip = new ZipArchive;
                $this->assertTrue($zip->open($file['path']));
                try {
                    foreach ($heights as $sheet => $height) {
                        $this->assertHeader($zip, $sheet, $height);
                    }
                } finally {
                    $zip->close();
                }
            } finally {
                unlink($file['path']);
            }
        }
    }

    public function test_category_workbook_preserves_cell_types_and_literal_text(): void
    {
        $category = Category::factory()->create();
        $file = app(ProductImportTemplateService::class)->create($category, [[
            'sku' => '0000123', 'name' => '=SUM(1,1)', 'slug' => '', 'article_number' => '0000456',
            'barcode' => '0012345678901', 'description' => "Первая строка\nВторая строка", 'brand_name' => null,
            'unit' => true, 'price' => 0, 'old_price' => 1200.50, 'stock_quantity' => 0,
            'is_active' => false, 'is_on_sale' => new \DateTimeImmutable('2026-12-22 12:34:00'),
        ]], true);
        try {
            $row = $this->readFirstSheet($file['path'])[1];
            $this->assertSame(['0000123', '=SUM(1,1)', '', '0000456', '0012345678901', "Первая строка\nВторая строка", '', true, 0, 1200.5, 0, false], array_slice($row, 0, 12));
            // This template has no date format; Excel stores the value as a serial number.
            $this->assertEqualsWithDelta(46378.523611111, $row[12], 0.000000001);
            $zip = new ZipArchive;
            $zip->open($file['path']);
            try {
                $this->assertStringNotContainsString('<f>', $zip->getFromName('xl/worksheets/sheet1.xml'));
            } finally {
                $zip->close();
            }
        } finally {
            unlink($file['path']);
        }
    }

    public function test_error_reports_preserve_their_distinct_value_and_message_rules(): void
    {
        $import = $this->storedImport(User::factory()->create());
        $import->rowErrors()->create([
            'row_number' => 2, 'name' => '0000123', 'messages' => ["Первая ошибка\nПодробности", 0, false, ''],
            'values' => ['sheet' => ' Цены ', 'row' => 0, 'sku' => '=0000123', 'name' => ' 0000456 ', 'updates' => ['price' => 0, 'old_price' => null, 'is_active' => false]],
        ]);
        foreach ([ProductPriceStatusErrorReportService::class, ProductGroupImportErrorReportService::class] as $service) {
            $file = app($service)->create($import);
            try {
                $rows = $this->readFirstSheet($file['path']);
                if ($service === ProductPriceStatusErrorReportService::class) {
                    $this->assertSame(['Лист', 'Строка', 'SKU', 'Изменения', 'Ошибки'], $rows[0]);
                    $this->assertSame([' Цены ', 0, '=0000123', '{"price":0,"old_price":null,"is_active":false}', "Первая ошибка\nПодробности; 0; ; "], $rows[1]);
                } else {
                    $this->assertSame(['Лист', 'Строка', 'Группа / SKU', 'Ошибки'], $rows[0]);
                    $this->assertSame(['Цены', '0', '0000456', "Первая ошибка\nПодробности; "], $rows[1]);
                }
            } finally {
                unlink($file['path']);
            }
        }
    }

    public function test_export_keeps_money_dates_widths_and_multiline_row_height(): void
    {
        Product::factory()->create([
            'category_id' => Category::factory()->create(['name' => 'Плитка'])->id,
            'brand_id' => Brand::factory()->create(['name' => 'Agat'])->id,
            'sku' => '0000123', 'barcode' => '0012345678901', 'name' => '=SUM(1,1)',
            'description' => "Первая\nВторая\nТретья", 'price' => 0, 'old_price' => 1200.50,
            'created_at' => '2026-12-22 12:34:00', 'updated_at' => '2026-12-22 12:34:00',
        ]);
        $file = app(ProductExportService::class)->create([], User::factory()->create());
        try {
            $row = $this->readFirstSheet($file['path'])[1];
            $this->assertSame('0000123', $row[0]);
            $this->assertSame('0012345678901', $row[2]);
            $this->assertSame('=SUM(1,1)', $row[3]);
            $this->assertSame([0, 1200.5], array_slice($row, 9, 2));
            foreach ([16, 17] as $column) {
                $this->assertInstanceOf(\DateTimeInterface::class, $row[$column]);
                $this->assertSame('2026-12-22 12:34:00', $row[$column]->format('Y-m-d H:i:s'));
            }
            $zip = new ZipArchive;
            $zip->open($file['path']);
            try {
                $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet1.xml'));
                $this->assertSame('56', $sheet->evaluate('string(//s:row[@r="2"]/@ht)'));
                $this->assertSame('48', $sheet->evaluate('string(//s:col[@min="4" and @max="5"]/@width)'));
                $styles = $this->xml($zip->getFromName('xl/styles.xml'));
                foreach (['J2' => '#,##0.00', 'K2' => '#,##0.00', 'Q2' => 'dd.mm.yyyy hh:mm', 'R2' => 'dd.mm.yyyy hh:mm'] as $cell => $expected) {
                    $styleId = (int) $sheet->evaluate("string(//s:c[@r='{$cell}']/@s)");
                    $formatId = $styles->evaluate('string(/s:styleSheet/s:cellXfs/s:xf['.($styleId + 1).']/@numFmtId)');
                    // OOXML reserves ID 4 for this built-in money format.
                    $format = $formatId === '4' ? '#,##0.00' : $styles->evaluate("string(//s:numFmt[@numFmtId='{$formatId}']/@formatCode)");
                    $this->assertSame($expected, $format);
                }
            } finally {
                $zip->close();
            }
        } finally {
            unlink($file['path']);
        }
    }

    private function storedImport(User $actor): ProductImport
    {
        return ProductImport::query()->create(['user_id' => $actor->id, 'original_filename' => 'test.xlsx', 'disk' => 'local', 'path' => 'test.xlsx', 'status' => 'completed']);
    }

    private function assertHeader(ZipArchive $zip, int $sheet, ?int $height): void
    {
        $worksheet = $this->xml($zip->getFromName("xl/worksheets/sheet{$sheet}.xml"));
        $this->assertSame($height === null ? '' : (string) $height, $worksheet->evaluate('string(//s:row[@r="1"]/@ht)'));
        $styleId = (int) $worksheet->evaluate('string(//s:c[@r="A1"]/@s)');
        $styles = $this->xml($zip->getFromName('xl/styles.xml'));
        $style = '/s:styleSheet/s:cellXfs/s:xf['.($styleId + 1).']';
        $fontId = (int) $styles->evaluate("string({$style}/@fontId)");
        $fillId = (int) $styles->evaluate("string({$style}/@fillId)");
        $this->assertSame(1.0, $styles->evaluate('count(/s:styleSheet/s:fonts/s:font['.($fontId + 1).']/s:b)'));
        $fontColor = $styles->evaluate('string(/s:styleSheet/s:fonts/s:font['.($fontId + 1).']/s:color/@rgb)');
        $fillColor = $styles->evaluate('string(/s:styleSheet/s:fills/s:fill['.($fillId + 1).']/s:patternFill/s:fgColor/@rgb)');
        $this->assertSame('FFFFFF', substr($fontColor, -6));
        $this->assertSame('23456B', substr($fillColor, -6));
        foreach (['horizontal' => 'center', 'vertical' => 'center', 'wrapText' => '1'] as $name => $value) {
            $this->assertSame($value, $styles->evaluate("string({$style}/s:alignment/@{$name})"));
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

    /** @return list<list<mixed>> */
    private function readFirstSheet(string $path): array
    {
        $reader = new Reader;
        try {
            $reader->open($path);
            foreach ($reader->getSheetIterator() as $sheet) {
                $rows = [];
                foreach ($sheet->getRowIterator() as $row) {
                    $rows[] = $row->toArray();
                }

                return $rows;
            }

            return [];
        } finally {
            $reader->close();
        }
    }
}
