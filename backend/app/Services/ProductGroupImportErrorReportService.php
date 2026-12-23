<?php

namespace App\Services;

use App\Models\ProductImport;
use App\Support\ExcelWorkbookFormat;
use DateTimeInterface;
use OpenSpout\Writer\XLSX\Writer;
use RuntimeException;
use Throwable;

final class ProductGroupImportErrorReportService
{
    /** @return array{path: string, name: string} */
    public function create(ProductImport $import): array
    {
        $path = tempnam(storage_path('app'), 'product-groups-errors-');
        if ($path === false) {
            throw new RuntimeException('Не удалось создать отчёт об ошибках.');
        }
        $writer = new Writer;
        try {
            $writer->openToFile($path);
            $writer->getCurrentSheet()->setName('Ошибки');
            $writer->addRow(ExcelWorkbookFormat::row(['Лист', 'Строка', 'Группа / SKU', 'Ошибки'], ExcelWorkbookFormat::headerStyle()));
            foreach ($import->rowErrors()->get() as $error) {
                $values = $error->values;
                $messages = $error->messages;
                $writer->addRow(ExcelWorkbookFormat::row([
                    $this->cellValue($values['sheet'] ?? null),
                    $this->cellValue($values['row'] ?? null),
                    $this->cellValue($values['name'] ?? $error->name),
                    implode('; ', array_values(array_filter($messages, 'is_string'))),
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

        return ['path' => $path, 'name' => "product-group-import-{$import->id}-errors.xlsx"];
    }

    private function cellValue(mixed $value): string
    {
        if ($value instanceof DateTimeInterface) {
            return $value->format('Y-m-d');
        }

        return is_scalar($value) ? trim((string) $value) : '';
    }
}
