<?php

namespace App\Services;

use App\Support\ProductGroupWorkbookSchema;
use DateTimeInterface;
use Generator;
use Illuminate\Validation\ValidationException;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\RowIterator;

/**
 * @phpstan-import-type GroupRow from ProductGroupWorkbookReader
 * @phpstan-import-type MemberRow from ProductGroupWorkbookReader
 * @phpstan-import-type ImportError from ProductGroupWorkbookReader
 */
final class ProductGroupWorkbookSheetReader
{
    private const MEMBERS_HEADERS = ['Ключ группы', 'SKU'];

    /** @return list<GroupRow> */
    public function groups(RowIterator $rows): array
    {
        $groups = [];
        foreach ($this->rows($rows, 'Группы') as $number => $values) {
            $groups[] = $this->group($number, $values);
        }

        return $groups;
    }

    /** @return array{members: array<string, list<MemberRow>>, errors: list<ImportError>} */
    public function members(RowIterator $rows): array
    {
        $members = [];
        $errors = [];
        foreach ($this->rows($rows, 'Состав') as $number => $values) {
            [$key, $sku] = $values;
            if ($key === '' || $sku === '') {
                $errors[] = $this->incompleteMember($number, $values);
            } else {
                $members[$key][] = ['sku' => $sku, 'row' => $number];
            }
        }

        return compact('members', 'errors');
    }

    /** @return Generator<int, list<string>> */
    private function rows(RowIterator $rows, string $sheet): Generator
    {
        $width = $sheet === 'Группы' ? count(ProductGroupWorkbookSchema::headers()) : count(self::MEMBERS_HEADERS);
        foreach ($rows as $number => $row) {
            if (! is_int($number)) {
                continue;
            }
            $values = $this->values($row);
            if ($number === 1) {
                $width = $this->headerWidth($values, $sheet);

                continue;
            }
            // Hidden dropdown data is outside the recognized template columns.
            $values = array_pad(array_slice($values, 0, $width), $width, '');
            if (array_filter($values, static fn (string $value): bool => $value !== '') === []) {
                continue;
            }
            if ($number > ProductGroupImportService::MAX_ROWS + 1) {
                throw ValidationException::withMessages(['file' => ["Лист «{$sheet}» поддерживает максимум ".ProductGroupImportService::MAX_ROWS.' строк.']]);
            }

            yield $number => $values;
        }
    }

    /** @param list<string> $values */
    private function headerWidth(array $values, string $sheet): int
    {
        // Excel may extend the header row to blank hidden helper columns.
        while ($values !== [] && end($values) === '') {
            array_pop($values);
        }
        if ($sheet === 'Группы' && $values === ProductGroupWorkbookSchema::legacyHeaders()) {
            return count($values);
        }
        $expected = $sheet === 'Группы' ? ProductGroupWorkbookSchema::headers() : self::MEMBERS_HEADERS;
        if ($values !== $expected) {
            throw ValidationException::withMessages(['file' => ["Лист «{$sheet}»: не изменяйте заголовки шаблона."]]);
        }

        return count($expected);
    }

    /**
     * @param  list<string>  $values
     * @return GroupRow
     */
    private function group(int $number, array $values): array
    {
        $slots = ProductGroupWorkbookSchema::ROLE_SLOTS;
        $group = [
            'row' => $number, 'action' => $values[0], 'key' => $values[1],
            'source' => $values[2], 'code' => $values[3], 'name' => $values[4],
            'axes' => $this->roles($values, 5),
        ];
        if (count($values) === count(ProductGroupWorkbookSchema::headers())) {
            $group['individuals'] = $this->roles($values, 5 + $slots);
        }

        return $group;
    }

    /**
     * @param  list<string>  $values
     * @return list<string>
     */
    private function roles(array $values, int $offset): array
    {
        return array_values(array_filter(array_slice($values, $offset, ProductGroupWorkbookSchema::ROLE_SLOTS), static fn (string $value): bool => $value !== ''));
    }

    /**
     * @param  list<string>  $values
     * @return ImportError
     */
    private function incompleteMember(int $number, array $values): array
    {
        return [
            'sheet' => 'Состав', 'row' => $number, 'name' => $values[0] ?: $values[1] ?: null,
            'messages' => ['Укажите ключ группы и SKU.'], 'values' => $values,
        ];
    }

    /** @return list<string> */
    private function values(Row $row): array
    {
        // Preserve sparse cell indexes when Excel spans omit hidden helpers.
        return array_replace(array_fill(0, $row->getNumCells(), ''), array_map($this->cellValue(...), $row->toArray()));
    }

    private function cellValue(mixed $value): string
    {
        if ($value instanceof DateTimeInterface) {
            return $value->format('Y-m-d');
        }

        return is_scalar($value) ? trim((string) $value) : '';
    }
}
