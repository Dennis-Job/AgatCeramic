<?php

namespace App\Rules;

use App\Support\RichTextContent;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use InvalidArgumentException;

final class RichTextContentRule implements ValidationRule
{
    public function __construct(
        private readonly bool $requireText = true,
        private readonly ?int $maxTextLength = null,
    ) {}

    #[\Override]
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        try {
            $body = (new RichTextContent)->toPlainText($value, $this->requireText);
            if ($this->maxTextLength !== null && mb_strlen($body) > $this->maxTextLength) {
                $fail("Текст не должен превышать {$this->maxTextLength} символов.");
            }
        } catch (InvalidArgumentException $exception) {
            $fail($exception->getMessage());
        }
    }
}
