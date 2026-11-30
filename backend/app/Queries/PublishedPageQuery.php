<?php

namespace App\Queries;

use App\Models\Page;
use App\Support\SiteFooter;
use App\Support\SiteHeader;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

class PublishedPageQuery
{
    public function __construct(private readonly PageBlockContentQuery $blocks) {}

    /** @return array<string, mixed> */
    public function get(string $slug): array
    {
        return $this->project($this->publishedSlug($slug)->firstOrFail());
    }

    /** @return array{title: mixed, seo: array<string, mixed>}|null */
    public function seo(string $slug): ?array
    {
        $snapshot = $this->publishedSlug($slug)->first(['published_snapshot'])?->published_snapshot;
        if ($snapshot === null) {
            return null;
        }
        /** @var array<string, mixed> $seo */
        $seo = $snapshot['seo'] ?? [];

        return ['title' => $snapshot['title'] ?? null, 'seo' => $this->blocks->seo($seo)];
    }

    /** @return Builder<Page> */
    private function publishedSlug(string $slug): Builder
    {
        return Page::query()->where('published_slug', $slug)->where('is_published', true)->whereNotNull('published_snapshot');
    }

    /** @return LengthAwarePaginator<int, array<string, mixed>> */
    public function listing(): LengthAwarePaginator
    {
        $pages = Page::query()->where('is_published', true)->whereNotNull('published_snapshot')->orderBy('id')->paginate(25);

        return new LengthAwarePaginator($pages->getCollection()->map(fn (Page $page): array => $this->project($page)),
            $pages->total(), $pages->perPage(), $pages->currentPage(), ['path' => $pages->path()]);
    }

    /** @return array<string, mixed> */
    public function project(Page $page): array
    {
        $snapshot = $page->published_snapshot;
        if ($snapshot === null) {
            throw new \LogicException('Published page must have a snapshot.');
        }
        /** @var list<array{id: string, type: string, enabled: bool, data: array<string, mixed>}> $contentBlocks */
        $contentBlocks = $snapshot['blocks'];
        /** @var array<string, mixed> $seo */
        $seo = $snapshot['seo'];
        /** @var array<string, mixed>|null $intro */
        $intro = $snapshot['intro'] ?? null;
        /** @var array{header?: array<string, mixed>, footer?: array<string, mixed>} $layout */
        $layout = $snapshot['site_layout'] ?? [];
        if (is_array($layout['footer'] ?? null) && is_array($layout['header'] ?? null)) {
            $layout['header'] = SiteHeader::resolve($layout['header'], $layout['footer']);
            $layout['footer'] = SiteFooter::resolve($layout['footer'], $layout['header']);
        }

        return [
            'id' => $page->id, 'slug' => $page->published_slug, 'title' => $snapshot['title'], 'body' => $snapshot['body'],
            'blocks' => $this->blocks->resolve($contentBlocks), 'seo' => $this->blocks->seo($seo),
            'intro' => $intro !== null ? $this->blocks->seo($intro) : null,
            'is_published' => true, 'published_at' => $page->published_at?->toAtomString(),
            'is_indexable' => $snapshot['is_indexable'] ?? true,
            'created_at' => $page->created_at?->toAtomString(), 'updated_at' => $page->published_at?->toAtomString(),
            'site_layout' => $this->blocks->seo($layout),
        ];
    }
}
