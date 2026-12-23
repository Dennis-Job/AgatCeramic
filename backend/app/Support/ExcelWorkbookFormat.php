<?php

namespace App\Support;

use DateInterval;
use DateTimeInterface;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Cell\StringCell;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Common\Entity\Style\CellAlignment;
use OpenSpout\Common\Entity\Style\CellVerticalAlignment;
use OpenSpout\Common\Entity\Style\Style;

final class ExcelWorkbookFormat
{
    /** @param list<mixed> $values */
    public static function row(array $values, ?Style $style = null): Row
    {
        return new Row(array_map(self::cell(...), $values), $style);
    }

    public static function cell(mixed $value, ?Style $style = null): Cell
    {
        // Keep literal strings, including leading zeroes and formula-like text, as text.
        return is_string($value) ? new StringCell($value, $style) : Cell::fromValue(self::cellScalar($value), $style);
    }

    public static function stringValue(mixed $value): string
    {
        if (is_string($value) || is_int($value) || is_float($value)) {
            return (string) $value;
        }

        return is_object($value) && method_exists($value, '__toString') ? (string) $value : '';
    }

    public static function headerStyle(): Style
    {
        return (new Style)->setFontBold()->setFontColor('FFFFFF')->setCellAlignment(CellAlignment::CENTER)->setCellVerticalAlignment(CellVerticalAlignment::CENTER)->setBackgroundColor('23456B')->setShouldWrapText();
    }

    private static function cellScalar(mixed $value): bool|DateTimeInterface|DateInterval|float|int|string|null
    {
        if (is_bool($value) || $value instanceof DateTimeInterface || $value instanceof DateInterval || is_float($value) || is_int($value) || is_string($value) || $value === null) {
            return $value;
        }

        return self::stringValue($value);
    }
}
