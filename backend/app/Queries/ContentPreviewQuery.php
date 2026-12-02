<?php

namespace App\Queries;

use App\Models\Page;

class ContentPreviewQuery
{
    public function __construct(
        private readonly PageBlockContentQuery $content,
        private readonly SiteAppearanceQuery $appearance,
    ) {}

    /**
     * @return array{
     *     page: array{
     *         title: string,
     *         slug: string,
     *         body: string,
     *         blocks: list<array{id: string, type: string, enabled: bool, data: array<string, mixed>}>,
     *         seo: array<string, mixed>,
     *         intro: array<string, mixed>|null
     *     },
     *     appearance: array{header: array<string, mixed>, footer: array<string, mixed>, filters: array{visible_options_limit: int|null}}
     * }
     */
    public function get(string $slug): array
    {
        // Legacy home edits are synchronized into this canonical saved draft.
        $page = Page::query()->where('slug', $slug)->firstOrFail();
        $appearance = $this->appearance->get(true);
        unset($appearance['has_unpublished_changes']);

        return [
            'page' => [
                'title' => $page->title,
                'slug' => $page->slug,
                'body' => $page->body,
                'blocks' => $this->content->resolve($page->blocks),
                'seo' => $this->content->seo($page->seo),
                'intro' => $page->intro !== null ? $this->content->seo($page->intro) : null,
            ],
            'appearance' => $appearance,
        ];
    }
}
