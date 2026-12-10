<?php

namespace App\Data;

final readonly class SitemapEntry
{
    public function __construct(
        public string $kind,
        public string $slug,
        public ?string $brandSlug,
        public ?string $publishedAt,
        public bool $isIndexable,
        public ?string $canonicalPath,
        public ?string $robots,
    ) {}
}
