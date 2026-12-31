<?php

namespace App\Services;

use App\Support\ExcelTemplateXml;
use App\Support\ExcelWorkbookFormat;
use OpenSpout\Writer\XLSX\Entity\SheetView;
use OpenSpout\Writer\XLSX\Writer;
use RuntimeException;
use Throwable;
use ZipArchive;

final class ProductPriceStatusTemplateService
{
    public function __construct(private readonly ExcelTemplateXml $xml) {}

    /** @return array{path: string, name: string} */
    public function createTemplate(): array
    {
        $path = tempnam(storage_path('app'), 'price-status-template-');
        if ($path === false) {
            throw new RuntimeException('Не удалось создать файл шаблона.');
        }
        $writer = new Writer;
        try {
            $writer->openToFile($path);
            foreach (ProductPriceStatusWorkbookReader::HEADERS as $sheetName => $headers) {
                $sheet = $writer->getCurrentSheet();
                $sheet->setName($sheetName)->setSheetView((new SheetView)->setFreezeRow(2));
                foreach (array_keys($headers) as $index) {
                    $sheet->setColumnWidth($index === 0 ? 26 : 20, $index + 1);
                }
                $writer->addRow(ExcelWorkbookFormat::row($headers, ExcelWorkbookFormat::headerStyle())->setHeight(36));
                if ($sheetName !== 'Распродажа') {
                    $writer->addNewSheetAndMakeItCurrent();
                }
            }
            $writer->close();
            $this->addBooleanValidation($path);
        } catch (Throwable $exception) {
            try {
                $writer->close();
            } catch (Throwable) {
            }
            @unlink($path);
            throw $exception;
        }

        return ['path' => $path, 'name' => 'product-price-status-template.xlsx'];
    }

    private function addBooleanValidation(string $path): void
    {
        $this->xml->edit($path, function (ZipArchive $zip): void {
            foreach ([2, 3] as $sheetNumber) {
                $part = "xl/worksheets/sheet{$sheetNumber}.xml";
                $sheet = $this->xml->readPart($zip, $part, 'Не удалось прочитать структуру шаблона Excel.');
                $this->xml->insertDataValidations($sheet, [
                    $this->xml->listValidation($sheet, 'B2:B5001', '"Да,Нет"'),
                ]);
                $this->xml->writePart($zip, $part, $sheet, 'Не удалось сохранить структуру шаблона Excel.');
            }
        });
    }
}
