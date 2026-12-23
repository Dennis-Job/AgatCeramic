<?php

namespace Tests\Feature\Services;

use App\Models\Attribute;
use App\Services\ProductGroupImportTemplateService;
use App\Services\ProductImportTemplateValidationWriter;
use DOMDocument;
use DOMXPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;
use ZipArchive;

class ExcelTemplateXmlTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('lookupCases')]
    public function test_group_dropdowns_keep_ranges_hidden_roles_and_excel_style_order(bool $populated): void
    {
        if ($populated) {
            Attribute::factory()->create(['name' => 'A & <Цвет>', 'slug' => 'color', 'type' => 'string']);
            Attribute::factory()->create(['name' => 'B Описание', 'slug' => 'description', 'type' => 'text']);
        }
        $file = app(ProductGroupImportTemplateService::class)->createTemplate();
        try {
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($file['path']));
            try {
                $sheet = $this->xml($zip->getFromName('xl/worksheets/sheet1.xml'));
                $this->assertSame(3.0, $sheet->evaluate('count(//s:dataValidation)'));
                foreach (['A2:A5001' => '"Не изменять,Создать,Изменить,Расформировать"', 'F2:Y5001' => '$AT$2:$AT$2', 'Z2:AS5001' => '$AU$2:$AU$'.($populated ? '3' : '2')] as $range => $formula) {
                    $rule = '//s:dataValidation[@sqref="'.$range.'"]';
                    $this->assertSame($formula, $sheet->evaluate('string('.$rule.'/s:formula1)'));
                    foreach (['type' => 'list', 'allowBlank' => '1', 'showErrorMessage' => '1', 'showInputMessage' => '1'] as $name => $value) {
                        $this->assertSame($value, $sheet->evaluate('string('.$rule.'/@'.$name.')'));
                    }
                    // OOXML defaults an omitted errorStyle to stop.
                    $this->assertContains($sheet->evaluate('string('.$rule.'/@errorStyle)'), ['', 'stop']);
                }
                $this->assertSame(1.0, $sheet->evaluate('count(//s:col[@min="46" and @max="47" and @hidden="1"])'));
                $this->assertSame(1.0, $sheet->evaluate('count(//s:dataValidations/following-sibling::s:legacyDrawing)'));
                $this->assertSame($populated ? 'A & <Цвет>' : '', $sheet->evaluate('string(//s:c[@r="AT2"]/s:is/s:t)'));
                $this->assertSame($populated ? 'B Описание' : '', $sheet->evaluate('string(//s:c[@r="AU3"]/s:is/s:t)'));
                $workbook = $this->xml($zip->getFromName('xl/workbook.xml'));
                $this->assertSame(0.0, $workbook->evaluate('count(//s:definedName)'));
                $styles = $this->xml($zip->getFromName('xl/styles.xml'));
                $this->assertSame(0.0, $styles->evaluate('count(//s:fgColor[string-length(@rgb)=6])'));
                $this->assertSame(0.0, $styles->evaluate('count(//s:font/s:b/preceding-sibling::s:sz | //s:font/s:sz/preceding-sibling::s:name)'));
            } finally {
                $zip->close();
            }
        } finally {
            $this->assertTrue(unlink($file['path']));
        }
    }

    public static function lookupCases(): iterable
    {
        yield 'empty lookups' => [false];
        yield 'different axis and individual lookups' => [true];
    }

    #[DataProvider('invalidParts')]
    public function test_category_xml_failure_releases_archive_for_reopening_and_deletion(string $part, string $source, string $message): void
    {
        $path = tempnam(sys_get_temp_dir(), 'template-xml-');
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path, ZipArchive::OVERWRITE));
        $zip->addFromString('xl/workbook.xml', '<workbook><sheets><sheet/><sheet/></sheets></workbook>');
        $zip->addFromString('xl/worksheets/sheet1.xml', '<worksheet/>');
        $zip->addFromString('xl/styles.xml', '<styleSheet><cellXfs><xf/></cellXfs></styleSheet>');
        if ($source === '') {
            $zip->deleteName($part);
        } else {
            $zip->addFromString($part, $source);
        }
        $zip->close();
        try {
            try {
                app(ProductImportTemplateValidationWriter::class)->apply($path, [], [], []);
                $this->fail('Invalid workbook must be rejected.');
            } catch (RuntimeException $exception) {
                $this->assertSame($message, $exception->getMessage());
            }
            $this->assertTrue($zip->open($path));
            $zip->close();
        } finally {
            $this->assertTrue(unlink($path));
        }
    }

    public static function invalidParts(): iterable
    {
        yield 'missing workbook' => ['xl/workbook.xml', '', 'Не удалось прочитать структуру шаблона Excel.'];
        yield 'missing sheet' => ['xl/worksheets/sheet1.xml', '', 'Не удалось прочитать лист товаров шаблона Excel.'];
        yield 'missing styles' => ['xl/styles.xml', '', 'Не удалось прочитать стили шаблона Excel.'];
        yield 'missing cell formats' => ['xl/styles.xml', '<styleSheet/>', 'Не удалось прочитать форматы ячеек шаблона Excel.'];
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
