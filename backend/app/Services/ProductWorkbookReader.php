<?php

namespace App\Services;

use App\Support\XlsxReaderCleanup;
use Illuminate\Filesystem\Filesystem;
use Illuminate\Validation\ValidationException;
use OpenSpout\Reader\XLSX\Options;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Reader\XLSX\RowIterator;
use RuntimeException;
use Throwable;

/**
 * Owns the workbook lifetime and binds its product and SEO sheets without planning mutations.
 *
 * @phpstan-type ImportRow array{row: int, values: list<mixed>}
 * @phpstan-type Workbook array{headers: list<string>, rows: list<ImportRow>, seoProducts: array<string, array<string, mixed>>, localized: bool}
 */
final class ProductWorkbookReader
{
    public function __construct(
        private readonly ProductImportValueParser $values,
        private readonly ProductWorkbookHeaderParser $headers,
        private readonly ProductWorkbookSheetReader $sheets,
        private readonly XlsxReaderCleanup $cleanup,
        private readonly Filesystem $files,
    ) {}

    /** @return Workbook */
    public function read(string $path): array
    {
        $temporaryDirectory = sys_get_temp_dir().'/agat-workbook-'.bin2hex(random_bytes(16));
        $reader = null;
        $rows = null;

        try {
            if (! $this->files->makeDirectory($temporaryDirectory, 0700)) {
                throw new RuntimeException('Не удалось создать временный каталог чтения XLSX.');
            }
            $options = new Options;
            // Errors and durable queue checkpoints must refer to physical Excel rows.
            $options->SHOULD_PRESERVE_EMPTY_ROWS = true;
            $options->setTempFolder($temporaryDirectory);
            $reader = new Reader($options);
            $reader->open($path);

            return $this->readSheets($reader, $rows);
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (Throwable) {
            throw ValidationException::withMessages(['file' => ['Не удалось прочитать XLSX-файл. Проверьте, что файл не повреждён.']]);
        } finally {
            try {
                $this->cleanup->close($reader, $rows);
            } finally {
                // OpenSpout skips cache cleanup when open() fails partway through initialization.
                unset($rows, $reader);
                $this->files->deleteDirectory($temporaryDirectory);
            }
        }
    }

    /** @return Workbook */
    private function readSheets(Reader $reader, ?RowIterator &$rows): array
    {
        $products = ['headers' => [], 'rows' => []];
        $seoProducts = [];
        $seoAttributes = [];
        $firstSheet = true;
        foreach ($reader->getSheetIterator() as $sheet) {
            if ($firstSheet) {
                $rows = $sheet->getRowIterator();
                $products = $this->sheets->products($rows);
                $firstSheet = false;
            } elseif ($sheet->getName() === 'SEO товаров') {
                $rows = $sheet->getRowIterator();
                $seoProducts = $this->indexSeoProducts($this->sheets->seo($rows, $sheet->getName()), $seoProducts);
            } elseif ($sheet->getName() === 'SEO характеристик') {
                $rows = $sheet->getRowIterator();
                $seoAttributes = $this->sheets->seo($rows, $sheet->getName());
            }
        }

        return $this->assemble($products['headers'], $products['rows'], $seoProducts, $seoAttributes);
    }

    /**
     * @param  list<string>  $headers
     * @param  list<ImportRow>  $rows
     * @param  array<string, array<string, mixed>>  $seoProducts
     * @param  list<array<string, mixed>>  $seoAttributes
     * @return Workbook
     */
    private function assemble(array $headers, array $rows, array $seoProducts, array $seoAttributes): array
    {
        if ($headers === []) {
            throw ValidationException::withMessages(['file' => ['XLSX-файл не содержит строки заголовков.']]);
        }
        if ($rows === []) {
            throw ValidationException::withMessages(['file' => ['XLSX-файл не содержит товаров для импорта.']]);
        }
        $localized = in_array('SKU', $headers, true);

        return [
            'headers' => $localized ? $this->headers->localized($headers, $seoAttributes) : $this->headers->normalize($headers),
            'rows' => $rows,
            'seoProducts' => $seoProducts,
            'localized' => $localized,
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, array<string, mixed>>  $products
     * @return array<string, array<string, mixed>>
     */
    private function indexSeoProducts(array $rows, array $products): array
    {
        foreach ($rows as $row) {
            $sku = $this->values->nullableString($row['SKU'] ?? null);
            if ($sku === null || isset($products[$sku])) {
                throw ValidationException::withMessages(['file' => ['На листе SEO товаров SKU должны быть заполнены и не повторяться.']]);
            }
            $products[$sku] = $row;
        }

        return $products;
    }
}
