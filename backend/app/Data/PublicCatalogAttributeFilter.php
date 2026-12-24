<?php

namespace App\Data;

use App\Models\Attribute;

/** A validated attribute predicate, independent of the HTTP transport. */
final readonly class PublicCatalogAttributeFilter
{
    /** @param array{values?: list<string>, min?: string, max?: string, text?: string} $criteria */
    public function __construct(
        public Attribute $attribute,
        public array $criteria,
    ) {}
}
