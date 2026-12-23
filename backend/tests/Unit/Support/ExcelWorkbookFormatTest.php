<?php

namespace Tests\Unit\Support;

use App\Support\ExcelWorkbookFormat;
use OpenSpout\Common\Entity\Cell\BooleanCell;
use OpenSpout\Common\Entity\Cell\DateIntervalCell;
use OpenSpout\Common\Entity\Cell\DateTimeCell;
use OpenSpout\Common\Entity\Cell\EmptyCell;
use OpenSpout\Common\Entity\Cell\FormulaCell;
use OpenSpout\Common\Entity\Cell\NumericCell;
use OpenSpout\Common\Entity\Cell\StringCell;
use OpenSpout\Common\Entity\Style\Style;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class ExcelWorkbookFormatTest extends TestCase
{
    #[DataProvider('cellValues')]
    public function test_cells_preserve_the_value_type_and_optional_style(mixed $value, string $type, mixed $expected): void
    {
        $style = (new Style)->setFormat('#,##0.00');
        $cell = ExcelWorkbookFormat::cell($value, $style);
        $this->assertInstanceOf($type, $cell);
        $this->assertSame($expected, $cell->getValue());
        $this->assertSame($style, $cell->getStyle());
        $row = ExcelWorkbookFormat::row([$value]);
        $this->assertInstanceOf($type, $row->getCells()[0]);
        $this->assertSame([$expected], $row->toArray());
    }

    public static function cellValues(): iterable
    {
        yield 'integer zero' => [0, NumericCell::class, 0];
        yield 'float zero' => [0.0, NumericCell::class, 0.0];
        yield 'text zero' => ['0', StringCell::class, '0'];
        yield 'null' => [null, EmptyCell::class, null];
        yield 'empty string' => ['', StringCell::class, ''];
        yield 'false' => [false, BooleanCell::class, false];
        yield 'true' => [true, BooleanCell::class, true];
        yield 'price' => [1200.50, NumericCell::class, 1200.50];
        yield 'SKU' => ['0000123', StringCell::class, '0000123'];
        yield 'barcode' => ['0012345678901', StringCell::class, '0012345678901'];
        yield 'multiline' => ["Первая\nВторая", StringCell::class, "Первая\nВторая"];
        yield 'literal formula' => ['=SUM(1,1)', StringCell::class, '=SUM(1,1)'];
        $date = new \DateTimeImmutable('2026-12-22 12:34:00');
        yield 'date' => [$date, DateTimeCell::class, $date];
        $interval = new \DateInterval('PT2H');
        yield 'interval' => [$interval, DateIntervalCell::class, $interval];
        yield 'unsupported array' => [[], EmptyCell::class, ''];
        yield 'unsupported object' => [new \stdClass, EmptyCell::class, ''];
        yield 'stringable' => [new class implements \Stringable
        {
            public function __toString(): string
            {
                return '0000123';
            }
        }, StringCell::class, '0000123'];
        // Converted objects historically use OpenSpout's type detection, unlike literal strings.
        yield 'formula from stringable' => [new class implements \Stringable
        {
            public function __toString(): string
            {
                return '=SUM(1,1)';
            }
        }, FormulaCell::class, '=SUM(1,1)'];
    }

    public function test_message_text_conversion_does_not_change_boolean_or_unsupported_values(): void
    {
        foreach (['0' => 0, '12.5' => 12.5, 'Текст' => 'Текст'] as $expected => $value) {
            $this->assertSame((string) $expected, ExcelWorkbookFormat::stringValue($value));
        }
        foreach ([null, true, false, [], new \stdClass, new \DateTimeImmutable] as $value) {
            $this->assertSame('', ExcelWorkbookFormat::stringValue($value));
        }
    }

    public function test_rows_keep_their_style_and_header_styles_are_independent(): void
    {
        $header = ExcelWorkbookFormat::headerStyle();
        $this->assertSame($header, ExcelWorkbookFormat::row(['SKU'], $header)->getStyle());
        $header->setBackgroundColor('000000');
        $next = ExcelWorkbookFormat::headerStyle();
        $this->assertNotSame($header, $next);
        $this->assertTrue($next->isFontBold());
        $this->assertSame('FFFFFF', $next->getFontColor());
        $this->assertSame('23456B', $next->getBackgroundColor());
        $this->assertSame('center', $next->getCellAlignment());
        $this->assertSame('center', $next->getCellVerticalAlignment());
        $this->assertTrue($next->shouldWrapText());
    }
}
