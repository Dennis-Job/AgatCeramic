<?php

namespace Tests\Feature\Services;

use App\Models\Attribute;
use App\Services\ProductWorkbookReader;
use App\Support\ProductWorkbookSchema;
use DOMDocument;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;
use ZipArchive;

class ProductWorkbookReaderTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('sparseLayouts')]
    public function test_empty_and_omitted_rows_keep_physical_numbers(bool $localized, bool $omitRows): void
    {
        $headers = $localized ? array_values(ProductWorkbookSchema::MANAGER_HEADERS) : ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS;
        $this->withWorkbook([
            'Товары' => [$headers, [], ['00123'], [], ['00456'], [' ', null], [], ['00789']],
            'SEO товаров' => [['SKU', 'URL товара (slug)'], [], ['00123', 'first-tile']],
        ], function (array $book) use ($localized): void {
            $this->assertSame($localized, $book['localized']);
            $this->assertSame([3, 5, 8], array_column($book['rows'], 'row'));
            $this->assertSame(['00123', '00456', '00789'], array_column(array_column($book['rows'], 'values'), 0));
            $this->assertSame(['00123' => ['SKU' => '00123', 'URL товара (slug)' => 'first-tile']], $book['seoProducts']);
        }, omittedRows: $omitRows ? [2, 4, 7] : []);
    }

    public static function sparseLayouts(): iterable
    {
        foreach ([false, true] as $localized) {
            foreach ([false, true] as $omitted) {
                yield ($localized ? 'localized' : 'technical').($omitted ? ' omitted rows' : ' empty rows') => [$localized, $omitted];
            }
        }
    }

    #[DataProvider('sparseLayouts')]
    public function test_headers_after_empty_rows_remain_supported_on_product_and_seo_sheets(bool $localized, bool $omitRows): void
    {
        $headers = $localized
            ? [...array_values(ProductWorkbookSchema::MANAGER_HEADERS), 'Цвет']
            : [...ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, 'attribute.color'];
        $this->withWorkbook([
            'Товары' => [[], [], $headers, [], ['00123'], [], ['00456']],
            'SEO товаров' => [[], [], ['SKU', 'URL товара (slug)'], [], ['00123', 'first-tile']],
            'SEO характеристик' => [[], ['Название', 'URL характеристики (slug)'], [], ['Цвет', 'color']],
        ], function (array $book): void {
            $this->assertSame([5, 7], array_column($book['rows'], 'row'));
            $this->assertSame('attribute.color', end($book['headers']));
            $this->assertSame(['00123' => ['SKU' => '00123', 'URL товара (slug)' => 'first-tile']], $book['seoProducts']);
        }, omittedRows: $omitRows ? [1, 2, 4, 6] : []);
    }

    public function test_technical_layout_preserves_values_padding_and_ignores_other_sheets(): void
    {
        $headers = ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS;
        $input = $headers;
        $input[0] = "\xEF\xBB\xBF id ";
        $this->withWorkbook([
            'Товары' => [array_merge($input, ['', null]), [null, '00123', ' Плитка '], [' ', null], [7, '00456', false]],
            'Справочники' => [['Not a product header'], ['ignored']],
        ], function (array $book) use ($headers): void {
            $this->assertSame($headers, $book['headers']);
            $this->assertFalse($book['localized']);
            $this->assertSame([], $book['seoProducts']);
            $this->assertSame([2, 4], array_column($book['rows'], 'row'));
            $this->assertSame(array_pad(['', '00123', ' Плитка '], count($headers), null), $book['rows'][0]['values']);
            $this->assertSame(false, $book['rows'][1]['values'][2]);
        });
    }

    #[DataProvider('seoPresence')]
    public function test_localized_layout_resolves_attributes_and_images_with_or_without_seo(bool $seo): void
    {
        Attribute::factory()->create(['name' => 'Длина', 'unit' => 'см', 'slug' => 'catalog-length']);
        $headers = [...array_values(ProductWorkbookSchema::MANAGER_HEADERS), 'Длина (см)', 'Основное изображение', 'Изображение 2'];
        $sheets = ['Товары' => [$headers, ['00123']]];
        if ($seo) {
            // SEO metadata wins over the catalogue, regardless of SEO sheet order.
            $sheets['SEO характеристик'] = [['Название', 'Единица измерения', 'URL характеристики (slug)'], ['Длина', 'см', 'seo-length']];
            $sheets['SEO товаров'] = [['SKU', 'URL товара (slug)'], ['00123', 'tile']];
        }
        $this->withWorkbook($sheets, function (array $book) use ($seo): void {
            $this->assertTrue($book['localized']);
            $this->assertSame([...array_keys(ProductWorkbookSchema::MANAGER_HEADERS), 'attribute.'.($seo ? 'seo-length' : 'catalog-length'), 'primary_image_url', 'image_url.2'], $book['headers']);
            $this->assertSame($seo ? ['00123' => ['SKU' => '00123', 'URL товара (slug)' => 'tile']] : [], $book['seoProducts']);
            $this->assertSame('00123', $book['rows'][0]['values'][0]);
        });
    }

    public static function seoPresence(): iterable
    {
        yield 'catalogue fallback' => [false];
        yield 'SEO sheets' => [true];
    }

    public function test_empty_seo_attribute_sheet_keeps_catalogue_fallback(): void
    {
        Attribute::factory()->create(['name' => 'Цвет', 'unit' => null, 'slug' => 'color']);
        $this->withWorkbook([
            'Товары' => [[...array_values(ProductWorkbookSchema::MANAGER_HEADERS), 'Цвет'], ['00123']],
            'SEO характеристик' => [['Название', 'URL характеристики (slug)']],
        ], fn (array $book) => $this->assertSame('attribute.color', end($book['headers'])));
    }

    #[DataProvider('invalidStructure')]
    public function test_structure_errors_keep_the_file_error_contract(array $sheets, string $message): void
    {
        $this->withWorkbook($sheets, null, $message);
    }

    public static function invalidStructure(): iterable
    {
        $technical = ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS;
        $manager = array_values(ProductWorkbookSchema::MANAGER_HEADERS);
        yield 'empty header' => ['sheets' => ['Товары' => [['', 'sku'], ['x']]], 'message' => 'Все заголовки XLSX должны быть непустыми текстовыми значениями.'];
        yield 'numeric header' => [['Товары' => [[42, 'sku'], ['x']]], 'Все заголовки XLSX должны быть непустыми текстовыми значениями.'];
        yield 'whitespace before header' => [['Товары' => [[' '], $technical, ['x']]], 'Все заголовки XLSX должны быть непустыми текстовыми значениями.'];
        yield 'duplicate after trim' => [['Товары' => [['sku', ' sku '], ['x']]], 'Заголовки XLSX не должны повторяться.'];
        yield 'missing technical columns' => [['Товары' => [array_slice($technical, 1), ['x']]], 'В XLSX отсутствуют обязательные столбцы: id.'];
        yield 'missing localized columns' => [['Товары' => [array_values(array_diff($manager, ['Цена'])), ['x']]], 'В XLSX отсутствуют обязательные столбцы: Цена.'];
        yield 'no product rows' => [['Товары' => [$technical]], 'XLSX-файл не содержит товаров для импорта.'];
        yield 'no headers' => [['Товары' => []], 'XLSX-файл не содержит строки заголовков.'];
        yield 'overflow after blank row' => [['Товары' => [$technical, [' '], [...array_fill(0, count($technical), null), 'extra']]], 'Строка 3: найдены значения за пределами заголовков.'];
        yield 'overflow after empty rows' => [['Товары' => [$technical, [], ['x'], [], [...array_fill(0, count($technical), null), 'extra']]], 'Строка 5: найдены значения за пределами заголовков.'];
        yield 'unknown localized attribute' => [['Товары' => [[...$manager, 'Неизвестная'], ['x']]], 'Столбец «Неизвестная» не найден или соответствует нескольким характеристикам. Проверьте лист SEO характеристик.'];
        yield 'duplicate SEO SKU' => [['Товары' => [$technical, ['x']], 'SEO товаров' => [['SKU'], ['00123'], ['00123']]], 'На листе SEO товаров SKU должны быть заполнены и не повторяться.'];
        yield 'empty SEO SKU' => [['Товары' => [$technical, ['x']], 'SEO товаров' => [['SKU', 'URL товара (slug)'], [null, 'tile']]], 'На листе SEO товаров SKU должны быть заполнены и не повторяться.'];
        yield 'duplicate SEO headers' => [['Товары' => [$technical, ['x']], 'SEO товаров' => [['SKU', 'SKU']]], 'Заголовки XLSX не должны повторяться.'];
        yield 'SEO attribute missing slug' => [['Товары' => [$manager, ['x']], 'SEO характеристик' => [['Название'], ['Цвет']]], 'Строка 1: столбец URL характеристики (slug) должен быть заполнен.'];
        yield 'ambiguous SEO attribute' => [['Товары' => [[...$manager, 'Цвет'], ['x']], 'SEO характеристик' => [['Название', 'URL характеристики (slug)'], ['Цвет', 'first'], ['Цвет', 'second']]], 'Столбец «Цвет» не найден или соответствует нескольким характеристикам. Проверьте лист SEO характеристик.'];
        yield 'two headers for same attribute' => [['Товары' => [[...$manager, 'Цвет', 'Оттенок'], ['x']], 'SEO характеристик' => [['Название', 'URL характеристики (slug)'], ['Цвет', 'color'], ['Оттенок', 'color']]], 'Несколько столбцов ссылаются на одну характеристику.'];
    }

    public function test_ambiguous_catalogue_attributes_are_rejected_without_seo(): void
    {
        Attribute::factory()->create(['name' => 'Цвет', 'unit' => 'тон', 'slug' => 'first-color']);
        Attribute::factory()->create(['name' => 'Цвет (тон)', 'unit' => null, 'slug' => 'second-color']);
        $this->withWorkbook(['Товары' => [[...array_values(ProductWorkbookSchema::MANAGER_HEADERS), 'Цвет (тон)'], ['x']]], null,
            'Столбец «Цвет (тон)» не найден или соответствует нескольким характеристикам. Проверьте лист SEO характеристик.');
    }

    public function test_empty_overflow_cells_are_allowed_and_seo_values_are_padded(): void
    {
        $this->withWorkbook([
            'Товары' => [ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, [...array_fill(0, count(ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS), 'x'), ' ', null]],
            'SEO товаров' => [['SKU', 'URL товара (slug)'], ['00123'], [' ', null]],
        ], function (array $book): void {
            $this->assertCount(count(ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS), $book['rows'][0]['values']);
            $this->assertSame(['00123' => ['SKU' => '00123', 'URL товара (slug)' => null]], $book['seoProducts']);
        });
    }

    #[DataProvider('rowLimits')]
    public function test_product_and_seo_row_limits(string $sheet, bool $overflow, bool $localized = false): void
    {
        $count = ProductWorkbookSchema::MAX_ROWS + (int) $overflow;
        $sheets = ['Товары' => [ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS, ['x']]];
        if ($sheet === 'Товары') {
            $headers = $localized ? array_values(ProductWorkbookSchema::MANAGER_HEADERS) : ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS;
            $sheets[$sheet] = [$headers, [], ...array_merge(...array_fill(0, $count, [['x'], [], [' ']]))];
        } else {
            $sheets[$sheet] = [['SKU'], ...array_map(static fn (int $index): array => ['SKU-'.$index], range(1, $count))];
        }
        $message = $overflow ? ($sheet === 'Товары' ? 'Один импорт поддерживает не более 5000 строк.' : 'На листе '.$sheet.' превышен лимит строк.') : null;
        $this->withWorkbook($sheets, function (array $book) use ($sheet): void {
            $this->assertCount(ProductWorkbookSchema::MAX_ROWS, $sheet === 'Товары' ? $book['rows'] : $book['seoProducts']);
            if ($sheet === 'Товары') {
                $this->assertSame(3, $book['rows'][0]['row']);
                $this->assertSame(15000, $book['rows'][ProductWorkbookSchema::MAX_ROWS - 1]['row']);
            }
        }, $message);
    }

    public static function rowLimits(): iterable
    {
        foreach (['Товары', 'SEO товаров'] as $sheet) {
            yield $sheet.' limit' => [$sheet, false];
            yield $sheet.' overflow' => [$sheet, true];
        }
        yield 'localized products limit' => ['Товары', false, true];
        yield 'localized products overflow' => ['Товары', true, true];
    }

    public function test_corrupt_file_is_rejected_and_immediately_released(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'product-reader-');
        file_put_contents($path, 'not a ZIP file');
        $this->readAndDelete($path, null, 'Не удалось прочитать XLSX-файл. Проверьте, что файл не повреждён.');
    }

    public function test_missing_sheet_xml_is_rejected_and_immediately_released(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'product-reader-');
        $writer = new Writer;
        $writer->openToFile($path);
        $writer->addRow(Row::fromValues(ProductWorkbookSchema::REQUIRED_IMPORT_HEADERS));
        $writer->close();
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($path));
        $this->assertTrue($zip->deleteName('xl/worksheets/sheet1.xml'));
        $zip->close();

        $this->readAndDelete($path, null, 'Не удалось прочитать XLSX-файл. Проверьте, что файл не повреждён.');
    }

    private function withWorkbook(array $sheets, ?callable $assertions = null, ?string $error = null, array $omittedRows = []): void
    {
        $path = tempnam(sys_get_temp_dir(), 'product-reader-');
        $writer = new Writer;
        $writer->openToFile($path);
        try {
            $first = true;
            foreach ($sheets as $name => $rows) {
                $sheet = $first ? $writer->getCurrentSheet() : $writer->addNewSheetAndMakeItCurrent();
                $first = false;
                $sheet->setName($name);
                foreach ($rows as $values) {
                    $writer->addRow(Row::fromValues($values));
                }
            }
        } finally {
            $writer->close();
        }
        if ($omittedRows !== []) {
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($path));
            try {
                $xml = new DOMDocument;
                $this->assertTrue($xml->loadXML($zip->getFromName('xl/worksheets/sheet1.xml')));
                foreach (iterator_to_array($xml->getElementsByTagName('row')) as $row) {
                    if (in_array((int) $row->getAttribute('r'), $omittedRows, true)) {
                        $row->parentNode->removeChild($row);
                    }
                }
                $this->assertTrue($zip->addFromString('xl/worksheets/sheet1.xml', $xml->saveXML()));
            } finally {
                $zip->close();
            }
        }
        $this->readAndDelete($path, $assertions, $error);
    }

    private function readAndDelete(string $path, ?callable $assertions, ?string $error): void
    {
        $gc = gc_enabled();
        gc_disable();
        try {
            try {
                $book = app(ProductWorkbookReader::class)->read($path);
                $this->assertNull($error, 'The workbook must be rejected.');
                if ($assertions !== null) {
                    $assertions($book);
                }
            } catch (ValidationException $exception) {
                $this->assertSame(['file' => [$error]], $exception->errors());
            }
        } finally {
            try {
                $this->assertTrue(unlink($path), 'The source must be deletable without garbage collection, including on Windows.');
            } finally {
                if ($gc) {
                    gc_enable();
                }
            }
        }
    }
}
