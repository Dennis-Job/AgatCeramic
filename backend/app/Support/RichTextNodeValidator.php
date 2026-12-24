<?php

namespace App\Support;

use InvalidArgumentException;

final class RichTextNodeValidator
{
    /**
     * @param  list<string>  $allowed
     *
     * @phpstan-assert array<string, mixed> $value
     */
    public function type(mixed $value, array $allowed): string
    {
        if (! is_array($value) || ! is_string($value['type'] ?? null) || ! in_array($value['type'], $allowed, true)) {
            throw new InvalidArgumentException('Некорректная структура документа.');
        }
        $type = $value['type'];
        $this->keys($value, match ($type) {
            'text' => ['type', 'text', 'marks'],
            'hardBreak' => ['type'],
            'paragraph', 'heading', 'orderedList' => ['type', 'attrs', 'content'],
            default => ['type', 'content'],
        });

        return $type;
    }

    /** @param array<string, mixed> $value */
    public function text(array $value): string
    {
        if (! is_string($value['text'] ?? null) || $value['text'] === '') {
            throw new InvalidArgumentException('Некорректный текст документа.');
        }
        $this->marks(array_key_exists('marks', $value) ? $value['marks'] : []);

        return $value['text'];
    }

    /**
     * @param  array<string, mixed>  $value
     * @return list<mixed>
     */
    public function children(string $type, array $value): array
    {
        $this->attributes($type, array_key_exists('attrs', $value) ? $value['attrs'] : []);
        $children = array_key_exists('content', $value) ? $value['content'] : [];
        if (! is_array($children) || ! array_is_list($children)
            || ($children === [] && ! in_array($type, ['paragraph', 'heading'], true))) {
            throw new InvalidArgumentException('Некорректные блоки документа.');
        }
        if ($type === 'listItem' && (! is_array($children[0] ?? null) || ($children[0]['type'] ?? null) !== 'paragraph')) {
            throw new InvalidArgumentException('Пункт списка должен начинаться с абзаца.');
        }

        return $children;
    }

    /** @return list<string> */
    public function allowedChildren(string $type): array
    {
        return match ($type) {
            'doc' => ['paragraph', 'heading', 'bulletList', 'orderedList'],
            'paragraph', 'heading' => ['text', 'hardBreak'],
            'bulletList', 'orderedList' => ['listItem'],
            'listItem' => ['paragraph', 'bulletList', 'orderedList'],
            default => throw new InvalidArgumentException('Неподдерживаемый блок документа.'),
        };
    }

    private function attributes(string $type, mixed $attrs): void
    {
        if (! is_array($attrs)) {
            throw new InvalidArgumentException('Некорректные атрибуты документа.');
        }
        $this->keys($attrs, match ($type) {
            'paragraph' => ['textAlign'],
            'heading' => ['level', 'textAlign'],
            'orderedList' => ['start'],
            default => [],
        });
        if ($type === 'heading' && ! in_array($attrs['level'] ?? null, [2, 3], true)) {
            throw new InvalidArgumentException('Допустимы заголовки второго и третьего уровня.');
        }
        if (array_key_exists('textAlign', $attrs) && ! in_array($attrs['textAlign'], ['left', 'right', 'justify'], true)) {
            throw new InvalidArgumentException('Некорректное выравнивание текста.');
        }
        if (array_key_exists('start', $attrs) && (! is_int($attrs['start']) || $attrs['start'] < 1)) {
            throw new InvalidArgumentException('Начальный номер списка должен быть положительным целым числом.');
        }
    }

    private function marks(mixed $marks): void
    {
        if (! is_array($marks) || ! array_is_list($marks) || count($marks) > 3) {
            throw new InvalidArgumentException('Некорректное форматирование текста.');
        }
        $seen = [];
        foreach ($marks as $mark) {
            $type = $this->markType($mark, $seen);
            $seen[] = $type;
            $this->keys($mark, $type === 'link' ? ['type', 'attrs'] : ['type']);
            if ($type === 'link') {
                $this->link($mark['attrs'] ?? null);
            }
        }
    }

    /**
     * @param  list<string>  $seen
     *
     * @phpstan-assert array<array-key, mixed> $mark
     */
    private function markType(mixed $mark, array $seen): string
    {
        if (! is_array($mark) || ! is_string($mark['type'] ?? null)
            || ! in_array($mark['type'], ['bold', 'italic', 'link'], true) || in_array($mark['type'], $seen, true)) {
            throw new InvalidArgumentException('Неподдерживаемое форматирование текста.');
        }

        return $mark['type'];
    }

    private function link(mixed $attrs): void
    {
        if (! is_array($attrs)) {
            throw new InvalidArgumentException('Некорректная ссылка.');
        }
        $this->keys($attrs, ['href']);
        if (! $this->safeLink($attrs['href'] ?? null)) {
            throw new InvalidArgumentException('Укажите безопасную ссылку HTTP, HTTPS, mailto или внутренний путь.');
        }
    }

    private function safeLink(mixed $href): bool
    {
        if (! is_string($href) || preg_match('/[\x00-\x20\x7f\\\\]/', $href) || preg_match('/%(?:0[0-9a-f]|1[0-9a-f]|7f)/i', $href)) {
            return false;
        }
        if (str_starts_with($href, '/') && ! str_starts_with($href, '//')) {
            return true;
        }
        if (str_starts_with(strtolower($href), 'mailto:')) {
            return filter_var(substr($href, 7), FILTER_VALIDATE_EMAIL) !== false;
        }

        return $this->httpLink($href);
    }

    private function httpLink(string $href): bool
    {
        $parts = parse_url($href);

        return filter_var($href, FILTER_VALIDATE_URL) !== false && is_array($parts)
            && in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
            && ! array_key_exists('user', $parts) && ! array_key_exists('pass', $parts);
    }

    /**
     * @param  array<array-key, mixed>  $value
     * @param  list<string>  $allowed
     */
    private function keys(array $value, array $allowed): void
    {
        if (array_diff(array_keys($value), $allowed) !== []) {
            throw new InvalidArgumentException('Неподдерживаемые поля документа.');
        }
    }
}
