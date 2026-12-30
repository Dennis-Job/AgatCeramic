<?php

namespace App\Services;

use App\Support\ProductWorkbookSchema;
use Illuminate\Validation\ValidationException;
use OpenSpout\Reader\XLSX\RowIterator;

/**
 * Reads worksheet structure, leaving column meaning and row value conversion to their parsers.
 *
 * @phpstan-import-type ImportRow from ProductWorkbookReader
 */
final class ProductWorkbookSheetReader
{
    public function __construct(
        private readonly ProductImportValueParser $values,
        private readonly ProductWorkbookHeaderParser $headers,
    ) {}

    /** @return array{headers: list<string>, rows: list<ImportRow>} */
    public function products(RowIterator $iterator): array
    {
        $headers = [];
        $rows = [];
        // Keep the first non-empty row as headers, as the default OpenSpout iterator did.
        foreach ($iterator as $index => $row) {
            if (! is_int($index) || $row->isEmpty()) {
                continue;
            }
            $values = $row->toArray();
            if ($headers === []) {
                $headers = $this->headers->normalize($values, false);

                continue;
            }
            if ($this->emptyRow($values)) {
                continue;
            }
            if (count($rows) >= ProductWorkbookSchema::MAX_ROWS) {
                throw ValidationException::withMessages(['file' => ['Один импорт поддерживает не более '.ProductWorkbookSchema::MAX_ROWS.' строк.']]);
            }
            if (count($values) > count($headers) && ! $this->emptyRow(array_slice($values, count($headers)))) {
                $this->values->rowError($index, 'найдены значения за пределами заголовков.');
            }
            $rows[] = ['row' => $index, 'values' => $this->fitToHeaders($values, $headers)];
        }

        return ['headers' => $headers, 'rows' => $rows];
    }

    /** @return list<array<string, mixed>> */
    public function seo(RowIterator $iterator, string $sheetName): array
    {
        $headers = [];
        $rows = [];
        foreach ($iterator as $row) {
            if ($row->isEmpty()) {
                continue;
            }
            $values = $row->toArray();
            if ($headers === []) {
                $headers = $this->headers->normalize($values, false);

                continue;
            }
            if ($this->emptyRow($values)) {
                continue;
            }
            if (count($rows) >= ProductWorkbookSchema::MAX_ROWS) {
                throw ValidationException::withMessages(['file' => ['На листе '.$sheetName.' превышен лимит строк.']]);
            }
            $rows[] = array_combine($headers, $this->fitToHeaders($values, $headers));
        }

        return $rows;
    }

    /**
     * @param  list<mixed>  $values
     * @param  list<string>  $headers
     * @return list<mixed>
     */
    private function fitToHeaders(array $values, array $headers): array
    {
        return array_pad(array_slice($values, 0, count($headers)), count($headers), null);
    }

    /** @param list<mixed> $values */
    private function emptyRow(array $values): bool
    {
        foreach ($values as $value) {
            if ($value !== null && (! is_string($value) || trim($value) !== '')) {
                return false;
            }
        }

        return true;
    }
}
