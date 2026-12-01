<?php

namespace App\Exceptions;

use RuntimeException;

final class SeoAiGenerationException extends RuntimeException
{
    public function __construct(public readonly bool $unavailable = false)
    {
        parent::__construct('SEO AI draft generation failed.');
    }
}
