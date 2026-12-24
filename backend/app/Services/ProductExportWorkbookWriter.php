<?php

namespace App\Services;

use App\Models\Product;
use App\Support\ExcelWorkbookFormat;
use App\Support\ProductExportColumns;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\Style;
use OpenSpout\Writer\AutoFilter;
use OpenSpout\Writer\Common\Entity\Sheet;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Writer;
use Throwable;

class ProductExportWorkbookWriter
{
    public function __construct(private readonly ProductExportRowMapper $rows) {}

    /**
     * @param  iterable<int, Product>  $products
     * @return non-negative-int
     */
    public function write(string $path, ProductExportColumns $columns, iterable $products): int
    {
        $writer = new Writer;

        try {
            $writer->openToFile($path);
            $headers = $columns->headers();
            $managerSheet = $this->managerSheet($writer, $headers, $columns->imageCount);
            $seoSheet = $this->seoSheet($writer);
            $this->attributeSheet($writer, $columns);
            $count = $this->writeProducts($writer, $managerSheet, $seoSheet, $columns, $products);
            $managerSheet->setAutoFilter(new AutoFilter(0, 1, count($headers) - 1, $count + 1));
            $seoSheet->setAutoFilter(new AutoFilter(0, 1, 6, $count + 1));
            $writer->close();

            return $count;
        } catch (Throwable $exception) {
            try {
                $writer->close();
            } catch (Throwable) {
                // Preserve the export failure while releasing resources when possible.
            }
            throw $exception;
        }
    }

    /** @param non-empty-list<string> $headers */
    private function managerSheet(Writer $writer, array $headers, int $imageCount): Sheet
    {
        $sheet = $writer->getCurrentSheet();
        $this->prepareSheet($writer, $sheet, 'Товары', $headers);
        $sheet->setColumnWidth(48, 4, 5);
        $sheet->setColumnWidth(26, 6, 7, 8, 16);
        $sheet->setColumnWidth(22, 17, 18);
        if ($imageCount > 0) {
            $sheet->setColumnWidthForRange(48, max(1, count($headers) - $imageCount + 1), count($headers));
        }

        return $sheet;
    }

    private function seoSheet(Writer $writer): Sheet
    {
        $sheet = $writer->addNewSheetAndMakeItCurrent();
        $this->prepareSheet($writer, $sheet, 'SEO товаров', [
            'SKU', 'Название', 'URL товара (slug)', 'Категория', 'URL категории (slug)', 'Бренд', 'URL бренда (slug)',
        ]);
        $sheet->setColumnWidth(42, 2, 3, 5, 7);

        return $sheet;
    }

    private function attributeSheet(Writer $writer, ProductExportColumns $columns): void
    {
        $sheet = $writer->addNewSheetAndMakeItCurrent();
        $this->prepareSheet($writer, $sheet, 'SEO характеристик', ['Название', 'Единица измерения', 'URL характеристики (slug)']);
        $sheet->setColumnWidth(36, 1, 3);
        foreach ($columns->attributes as $attribute) {
            $writer->addRow($this->row([$attribute->name, $attribute->unit, $attribute->slug], widths: [0 => 36, 2 => 36]));
        }
        $sheet->setAutoFilter(new AutoFilter(0, 1, 2, $columns->attributes->count() + 1));
    }

    /**
     * @param  iterable<int, Product>  $products
     * @return non-negative-int
     */
    private function writeProducts(Writer $writer, Sheet $managerSheet, Sheet $seoSheet, ProductExportColumns $columns, iterable $products): int
    {
        $count = 0;
        $moneyStyle = (new Style)->setFormat('#,##0.00');
        $dateStyle = (new Style)->setFormat('dd.mm.yyyy hh:mm');
        $widths = [3 => 48, 4 => 48, 5 => 26, 6 => 26, 7 => 26, 15 => 26, 16 => 22, 17 => 22] + $columns->imageWidths();
        foreach ($products as $product) {
            $writer->setCurrentSheet($managerSheet);
            $writer->addRow($this->row(
                $this->rows->manager($product, $columns),
                (new Style)->setShouldWrapText()->setBackgroundColor($count % 2 === 0 ? 'F2F6FC' : 'FFFFFF'),
                [9 => $moneyStyle, 10 => $moneyStyle, 16 => $dateStyle, 17 => $dateStyle],
                $widths,
            ));
            $writer->setCurrentSheet($seoSheet);
            $writer->addRow($this->row($this->rows->seo($product), widths: [1 => 42, 2 => 42, 4 => 42, 6 => 42]));
            $count++;
        }

        return $count;
    }

    /** @param list<string> $headers */
    private function prepareSheet(Writer $writer, Sheet $sheet, string $name, array $headers): void
    {
        $sheet->setName($name)->setSheetView((new SheetView)->setFreezeRow(2)->setFreezeColumn('B'));
        $sheet->setColumnWidthForRange(20, 1, max(1, count($headers)));
        $writer->addRow($this->row($headers, ExcelWorkbookFormat::headerStyle())->setHeight(42));
    }

    /**
     * @param  list<mixed>  $values
     * @param  array<int, Style>  $columnStyles
     * @param  array<int, int>  $widths
     */
    private function row(array $values, ?Style $style = null, array $columnStyles = [], array $widths = []): Row
    {
        $cells = [];
        $lines = 1;
        foreach ($values as $index => $value) {
            $cells[] = ExcelWorkbookFormat::cell($value, $columnStyles[$index] ?? null);
            if (is_string($value)) {
                $cellLines = 0;
                foreach (explode("\n", $value) as $line) {
                    $cellLines += max(1, (int) ceil(mb_strwidth($line) / (($widths[$index] ?? 20) - 4)));
                }
                $lines = max($lines, $cellLines);
            }
        }

        return (new Row($cells, $style ?? (new Style)->setShouldWrapText()))->setHeight(min(409, max(24, $lines * 16 + 8)));
    }
}
