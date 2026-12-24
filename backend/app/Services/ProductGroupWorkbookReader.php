<?php

namespace App\Services;

use App\Support\XlsxReaderCleanup;
use Illuminate\Validation\ValidationException;
use OpenSpout\Reader\XLSX\Options as ReaderOptions;
use OpenSpout\Reader\XLSX\Reader;
use OpenSpout\Reader\XLSX\RowIterator;
use Throwable;

/**
 * @phpstan-type GroupRow array{row: int, action: string, key: string, source: string, code: string, name: string, axes: list<string>, individuals?: list<string>}
 * @phpstan-type MemberRow array{sku: string, row: int}
 * @phpstan-type ImportError array{sheet: string, row: int|string, name: string|null, messages: list<string>, values: array<int|string, mixed>}
 */
final class ProductGroupWorkbookReader
{
    public function __construct(
        private readonly ProductGroupWorkbookSheetReader $sheets,
        private readonly XlsxReaderCleanup $cleanup,
    ) {}

    /** @return array{groups: list<GroupRow>, members: array<string,list<MemberRow>>, errors:list<ImportError>} */
    public function read(string $path): array
    {
        $options = new ReaderOptions;
        // Reports and the template limit use physical Excel rows, including gaps.
        $options->SHOULD_PRESERVE_EMPTY_ROWS = true;
        $reader = new Reader($options);
        $rows = null;
        try {
            $reader->open($path);

            return $this->readSheets($reader, $rows);
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (Throwable) {
            throw ValidationException::withMessages(['file' => ['Не удалось прочитать XLSX-файл. Проверьте, что он не повреждён.']]);
        } finally {
            $this->cleanup->close($reader, $rows);
        }
    }

    /** @return array{groups: list<GroupRow>, members: array<string, list<MemberRow>>, errors: list<ImportError>} */
    private function readSheets(Reader $reader, ?RowIterator &$rows): array
    {
        $groups = [];
        $members = [];
        $errors = [];
        $seen = [];
        foreach ($reader->getSheetIterator() as $sheet) {
            $name = $sheet->getName();
            if ($name === 'Группы') {
                $rows = $sheet->getRowIterator();
                $groups = $this->sheets->groups($rows);
            } elseif ($name === 'Состав') {
                $rows = $sheet->getRowIterator();
                ['members' => $members, 'errors' => $errors] = $this->sheets->members($rows);
            } else {
                continue;
            }
            $seen[$name] = true;
        }
        $this->validateWorkbook($seen, $groups);

        return compact('groups', 'members', 'errors');
    }

    /**
     * @param  array<string, true>  $seen
     * @param  list<GroupRow>  $groups
     */
    private function validateWorkbook(array $seen, array $groups): void
    {
        if (count($seen) !== 2) {
            throw ValidationException::withMessages(['file' => ['Файл должен содержать листы «Группы» и «Состав» из шаблона.']]);
        }
        if ($groups === []) {
            throw ValidationException::withMessages(['file' => ['Заполните хотя бы одну строку на листе «Группы».']]);
        }
    }
}
