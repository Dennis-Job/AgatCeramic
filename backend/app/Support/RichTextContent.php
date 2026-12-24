<?php

namespace App\Support;

use InvalidArgumentException;
use JsonException;

final class RichTextContent
{
    public function __construct(
        private readonly RichTextNodeValidator $nodes = new RichTextNodeValidator,
    ) {}

    public function toPlainText(mixed $content, bool $requireText = true): string
    {
        try {
            $serialized = json_encode($content, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES, 64);
        } catch (JsonException) {
            throw new InvalidArgumentException('Некорректная структура документа.');
        }
        if (strlen($serialized) > 200000) {
            throw new InvalidArgumentException('Документ превышает 200000 байт.');
        }
        $count = 0;
        $text = $this->node($content, ['doc'], 0, $count);
        if ($requireText && preg_match('/[^\s\p{Z}\p{Cf}]/u', $text) !== 1) {
            throw new InvalidArgumentException('Введите текст документа.');
        }

        return $text;
    }

    /** @param list<string> $allowed */
    private function node(mixed $value, array $allowed, int $depth, int &$count): string
    {
        if ($depth > 16 || ++$count > 5000) {
            throw new InvalidArgumentException('Некорректная структура документа.');
        }
        $type = $this->nodes->type($value, $allowed);
        if ($type === 'text') {
            return $this->nodes->text($value);
        }
        if ($type === 'hardBreak') {
            return "\n";
        }
        $children = $this->nodes->children($type, $value);
        $allowedChildren = $this->nodes->allowedChildren($type);
        $parts = [];
        foreach ($children as $child) {
            $parts[] = $this->node($child, $allowedChildren, $depth + 1, $count);
        }

        return implode(match ($type) {
            'doc' => "\n\n",
            'paragraph', 'heading' => '',
            default => "\n",
        }, $parts);
    }
}
