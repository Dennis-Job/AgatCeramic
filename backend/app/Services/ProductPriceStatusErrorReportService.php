<?php

namespace App\Services;

use App\Models\ProductImport;
use App\Support\ExcelWorkbookFormat;
use OpenSpout\Writer\XLSX\Writer;
use RuntimeException;
use Throwable;

final class ProductPriceStatusErrorReportService
{
    /** @return array{path: string, name: string} */
    public function create(ProductImport $import): array
    {
        $path = tempnam(storage_path('app'), 'price-status-errors-');
        if ($path === false) {
            throw new RuntimeException('Не удалось создать отчёт об ошибках.');
        }
        $writer = new Writer;
        try {
            $writer->openToFile($path);
            $writer->getCurrentSheet()->setName('Ошибки');
            $writer->addRow(ExcelWorkbookFormat::row(['Лист', 'Строка', 'SKU', 'Изменения', 'Ошибки'], ExcelWorkbookFormat::headerStyle()));
            foreach ($import->rowErrors()->get() as $error) {
                $values = $error->values ?? [];
                $messages = $error->messages;
                $writer->addRow(ExcelWorkbookFormat::row([
                    $values['sheet'] ?? '—', $values['row'] ?? '—', $values['sku'] ?? $error->name,
                    json_encode($values['updates'] ?? [], JSON_UNESCAPED_UNICODE),
                    implode('; ', array_map(ExcelWorkbookFormat::stringValue(...), $messages)),
                ]));
            }
            $writer->close();
        } catch (Throwable $exception) {
            try {
                $writer->close();
            } catch (Throwable) {
            }
            @unlink($path);
            throw $exception;
        }

        return ['path' => $path, 'name' => "product-price-status-import-{$import->id}-errors.xlsx"];
    }
}
