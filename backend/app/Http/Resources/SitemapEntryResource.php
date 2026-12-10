<?php

namespace App\Http\Resources;

use App\Data\SitemapEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

class SitemapEntryResource extends JsonResource
{
    /** @return array{kind: string, slug: string, published_at?: string|null, is_indexable?: bool, brand_slug?: string|null, canonical_path?: string|null, robots?: string|null} */
    #[\Override]
    public function toArray(Request $request): array
    {
        /** @var SitemapEntry $entry */
        $entry = $this->resource;

        return [
            'kind' => $entry->kind,
            'slug' => $entry->slug,
            ...match ($entry->kind) {
                'pages' => [
                    'published_at' => $entry->publishedAt === null ? null : Carbon::parse($entry->publishedAt)->toAtomString(),
                    'is_indexable' => $entry->isIndexable,
                ],
                'collections' => ['brand_slug' => $entry->brandSlug],
                default => ['canonical_path' => $entry->canonicalPath, 'robots' => $entry->robots],
            },
        ];
    }
}
