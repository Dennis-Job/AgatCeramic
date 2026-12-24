<?php

namespace Tests\Unit\Support;

use App\Support\RichTextContent;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class RichTextContentTest extends TestCase
{
    public function test_plain_text_preserves_block_separators_nested_lists_and_literal_text(): void
    {
        $content = self::document([
            ['type' => 'heading', 'attrs' => ['level' => 2, 'textAlign' => 'right'], 'content' => [self::text('Заголовок')]],
            self::paragraph([self::text('<b>Текст</b>', [['type' => 'bold'], ['type' => 'italic'], ['type' => 'link', 'attrs' => ['href' => '/contacts']]]), ['type' => 'hardBreak'], self::text('🙂')]),
            ['type' => 'orderedList', 'attrs' => ['start' => 3], 'content' => [
                ['type' => 'listItem', 'content' => [
                    self::paragraph([self::text('Первый')]),
                    ['type' => 'bulletList', 'content' => [['type' => 'listItem', 'content' => [self::paragraph([self::text('Вложенный')])]]]],
                    self::paragraph([self::text('Продолжение')]),
                ]],
                ['type' => 'listItem', 'content' => [self::paragraph([self::text('Второй')])]],
            ]],
            ['type' => 'heading', 'attrs' => ['level' => 3]],
            ['type' => 'paragraph'],
        ]);

        $this->assertSame("Заголовок\n\n<b>Текст</b>\n🙂\n\nПервый\nВложенный\nПродолжение\nВторой\n\n\n\n", (new RichTextContent)->toPlainText($content));
    }

    #[DataProvider('emptyDocuments')]
    public function test_text_requirement_is_optional_without_changing_the_plain_output(array $content, string $expected): void
    {
        $parser = new RichTextContent;
        $this->assertSame($expected, $parser->toPlainText($content, requireText: false));
        $this->expectExceptionMessage('Введите текст документа.');
        $parser->toPlainText($content);
    }

    public static function emptyDocuments(): iterable
    {
        yield 'omitted children' => [self::document([['type' => 'paragraph']]), ''];
        yield 'empty children' => [self::document([self::paragraph([])]), ''];
        yield 'empty heading' => [self::document([['type' => 'heading', 'attrs' => ['level' => 3]]]), ''];
        yield 'breaks and separators' => [self::document([self::paragraph([['type' => 'hardBreak']]), self::paragraph([])]), "\n\n\n"];
        yield 'unicode whitespace and format characters' => [self::document([self::paragraph([self::text(" \t\n\u{00a0}\u{2003}\u{200b}\u{feff}")])]), " \t\n\u{00a0}\u{2003}\u{200b}\u{feff}"];
    }

    #[DataProvider('invalidDocuments')]
    public function test_invalid_documents_keep_their_validation_messages_even_when_text_is_optional(mixed $content, string $message): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage($message);
        (new RichTextContent)->toPlainText($content, requireText: false);
    }

    public static function invalidDocuments(): iterable
    {
        $structure = 'Некорректная структура документа.';
        $fields = 'Неподдерживаемые поля документа.';
        $blocks = 'Некорректные блоки документа.';
        foreach ([null, false, 1, 'doc', new \stdClass, [], ['type' => 1], ['type' => 'paragraph'], ['type' => 'html']] as $index => $root) {
            yield 'root '.$index => [$root, $structure];
        }
        yield 'root attributes' => [self::document([self::paragraph([])]) + ['attrs' => []], $fields];
        yield 'numeric key' => [self::document([self::paragraph([])]) + [0 => 'extra'], $fields];
        foreach ([null, 'invalid', [], [1 => self::paragraph([])]] as $index => $children) {
            yield 'root children '.$index => [['type' => 'doc', 'content' => $children], $blocks];
        }
        yield 'omitted root children' => [['type' => 'doc'], $blocks];
        foreach ([self::text('x'), ['type' => 'hardBreak'], ['type' => 'listItem'], ['type' => 'unknown']] as $index => $block) {
            yield 'root child type '.$index => [self::document([$block]), $structure];
        }
        foreach ([null, ['type' => 'paragraph'], ['type' => 'doc'], ['type' => 'image']] as $index => $inline) {
            yield 'paragraph child type '.$index => [self::document([self::paragraph([$inline])]), $structure];
        }
        foreach ([null, 1, ''] as $index => $text) {
            yield 'text '.$index => [self::document([self::paragraph([['type' => 'text', 'text' => $text]])]), 'Некорректный текст документа.'];
        }
        yield 'omitted text' => [self::document([self::paragraph([['type' => 'text']])]), 'Некорректный текст документа.'];
        yield 'text attributes' => [self::document([self::paragraph([self::text('x') + ['attrs' => []]])]), $fields];
        yield 'break content' => [self::document([self::paragraph([['type' => 'hardBreak', 'content' => []]])]), $fields];
        yield 'paragraph text field' => [self::document([self::paragraph([]) + ['text' => 'x']]), $fields];
        yield 'null paragraph content' => [self::document([['type' => 'paragraph', 'content' => null]]), $blocks];
        foreach ([null, false, 'left'] as $index => $attrs) {
            yield 'attributes '.$index => [self::document([self::paragraph([]) + ['attrs' => $attrs]]), 'Некорректные атрибуты документа.'];
        }
        yield 'unknown attributes' => [self::document([self::paragraph([]) + ['attrs' => ['style' => 'color:red']]]), $fields];
        foreach ([null, 1, 4, '2', true] as $index => $level) {
            yield 'heading level '.$index => [self::document([['type' => 'heading', 'attrs' => ['level' => $level]]]), 'Допустимы заголовки второго и третьего уровня.'];
        }
        yield 'missing heading attributes' => [self::document([['type' => 'heading']]), 'Допустимы заголовки второго и третьего уровня.'];
        foreach ([null, 'center', 'LEFT', 1] as $index => $align) {
            yield 'alignment '.$index => [self::document([self::paragraph([]) + ['attrs' => ['textAlign' => $align]]]), 'Некорректное выравнивание текста.'];
        }
        foreach (['bulletList', 'orderedList'] as $type) {
            yield $type.' empty' => [self::document([['type' => $type, 'content' => []]]), $blocks];
            yield $type.' paragraph child' => [self::document([['type' => $type, 'content' => [self::paragraph([])]]]), $structure];
        }
        yield 'bullet list attributes' => [self::document([['type' => 'bulletList', 'attrs' => [], 'content' => []]]), $fields];
        foreach ([null, 0, -1, 1.0, '1', true] as $index => $start) {
            yield 'list start '.$index => [self::document([['type' => 'orderedList', 'attrs' => ['start' => $start]]]), 'Начальный номер списка должен быть положительным целым числом.'];
        }
        yield 'empty list item' => [self::document([['type' => 'bulletList', 'content' => [['type' => 'listItem']]]]), $blocks];
        yield 'list item must start with paragraph' => [self::document([['type' => 'bulletList', 'content' => [['type' => 'listItem', 'content' => [['type' => 'bulletList']]]]]]), 'Пункт списка должен начинаться с абзаца.'];
        foreach ([null, 'bold', [1 => ['type' => 'bold']], array_fill(0, 4, ['type' => 'bold'])] as $index => $marks) {
            yield 'marks shape '.$index => [self::document([self::paragraph([self::text('x', $marks)])]), 'Некорректное форматирование текста.'];
        }
        foreach ([[null], [['type' => 'underline']], [['type' => 'bold'], ['type' => 'bold']], [['type' => 1]]] as $index => $marks) {
            yield 'marks type '.$index => [self::document([self::paragraph([self::text('x', $marks)])]), 'Неподдерживаемое форматирование текста.'];
        }
        yield 'bold attributes' => [self::document([self::paragraph([self::text('x', [['type' => 'bold', 'attrs' => []]])])]), $fields];
        foreach ([['type' => 'link'], ['type' => 'link', 'attrs' => null]] as $index => $link) {
            yield 'link attributes '.$index => [self::document([self::paragraph([self::text('x', [$link])])]), 'Некорректная ссылка.'];
        }
        yield 'link unknown attributes' => [self::document([self::paragraph([self::text('x', [['type' => 'link', 'attrs' => ['href' => '/path', 'target' => '_blank']]])])]), $fields];
        yield 'validation order' => [self::document([['type' => 'heading', 'attrs' => ['level' => 1], 'content' => null]]), 'Допустимы заголовки второго и третьего уровня.'];
    }

    #[DataProvider('links')]
    public function test_link_allowlist(mixed $href, bool $allowed): void
    {
        if (! $allowed) {
            $this->expectExceptionMessage('Укажите безопасную ссылку HTTP, HTTPS, mailto или внутренний путь.');
        }
        $content = self::document([self::paragraph([self::text('Ссылка', [['type' => 'link', 'attrs' => ['href' => $href]]])])]);
        $this->assertSame('Ссылка', (new RichTextContent)->toPlainText($content));
    }

    public static function links(): iterable
    {
        foreach (['/', '/contacts?q=1#address', '/путь', '/a%20b', 'http://example.test', 'HTTPS://example.test/a?b=1#c', 'mailto:contact@example.test', 'MAILTO:contact@example.test'] as $href) {
            yield $href => [$href, true];
        }
        foreach ([null, 1, '', '//example.test', '/\\example.test', '/a%00', '/a%1F', '/a%7f', "/a\x7f", "/a\t", '/a b', 'javascript:alert(1)', 'data:text/html,test', '#anchor', 'relative', 'ftp://example.test', 'https:example.test', 'https://user:pass@example.test', 'https://user@example.test', 'mailto:bad', 'mailto:contact@example.test?subject=Hi'] as $index => $href) {
            yield 'unsafe '.$index => [$href, false];
        }
    }

    public function test_serialized_byte_limit_is_inclusive_and_counts_unescaped_utf8(): void
    {
        $overhead = strlen(json_encode(self::document([self::paragraph([self::text('')])]), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $text = '🙂'.str_repeat('x', 200000 - $overhead - strlen('🙂'));
        $parser = new RichTextContent;
        $this->assertSame($text, $parser->toPlainText(self::document([self::paragraph([self::text($text)])])));
        $this->expectExceptionMessage('Документ превышает 200000 байт.');
        $parser->toPlainText(self::document([self::paragraph([self::text($text.'x')])]));
    }

    public function test_node_limit_is_inclusive_and_counter_resets_between_documents(): void
    {
        $parser = new RichTextContent;
        $children = array_fill(0, 4998, self::text('x'));
        $content = self::document([self::paragraph($children)]);
        $this->assertSame(str_repeat('x', 4998), $parser->toPlainText($content));
        $this->assertSame(str_repeat('x', 4998), $parser->toPlainText($content));
        $children[] = self::text('x');
        $this->expectExceptionMessage('Некорректная структура документа.');
        $parser->toPlainText(self::document([self::paragraph($children)]));
    }

    public function test_depth_limit_accepts_depth_16_and_rejects_a_paragraph_at_depth_17(): void
    {
        $nested = self::paragraph([self::text('Глубина')]);
        for ($level = 0; $level < 7; $level++) {
            $nested = ['type' => 'bulletList', 'content' => [['type' => 'listItem', 'content' => [self::paragraph([]), $nested]]]];
        }
        // The extra paragraph at each level keeps every list item valid.
        $this->assertSame(str_repeat("\n", 7).'Глубина', (new RichTextContent)->toPlainText(self::document([$nested])));
        $nested = ['type' => 'bulletList', 'content' => [['type' => 'listItem', 'content' => [self::paragraph([]), $nested]]]];
        $this->expectExceptionMessage('Некорректная структура документа.');
        (new RichTextContent)->toPlainText(self::document([$nested]));
    }

    public function test_json_encoding_failures_are_reported_as_invalid_structure(): void
    {
        $recursive = ['type' => 'doc'];
        $recursive['content'] = [&$recursive];
        foreach ([$recursive, self::document([self::paragraph([self::text("\xff")])]), NAN, INF] as $content) {
            try {
                (new RichTextContent)->toPlainText($content);
                $this->fail('Invalid JSON must be rejected.');
            } catch (InvalidArgumentException $exception) {
                $this->assertSame('Некорректная структура документа.', $exception->getMessage());
            }
        }
    }

    private static function document(array $children): array
    {
        return ['type' => 'doc', 'content' => $children];
    }

    private static function paragraph(array $children): array
    {
        return ['type' => 'paragraph', 'content' => $children];
    }

    private static function text(string $text, mixed $marks = []): array
    {
        return ['type' => 'text', 'text' => $text, 'marks' => $marks];
    }
}
