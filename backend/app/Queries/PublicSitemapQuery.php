<?php

namespace App\Queries;

use App\Data\SitemapEntry;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Page;
use App\Models\ProductCollection;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Query\Builder as SqlBuilder;
use Illuminate\Support\Collection;
use UnexpectedValueException;

/**
 * @phpstan-type SitemapRow object{kind: string, slug: string|null, brand_slug: string|null, published_at: string|null, indexable_flag: string|null, canonical_path: string|null, robots: string|null}
 */
class PublicSitemapQuery
{
    public function __construct(private readonly PublicCatalogQuery $catalog) {}

    /** @return Collection<int, SitemapEntry> */
    public function entries(): Collection
    {
        $pages = Page::query()->published();
        // The text false represents only a JSON boolean on both supported database engines.
        $indexableFlag = $pages->getModel()->getConnection()->getDriverName() === 'sqlite'
            ? "json_type(published_snapshot, '$.is_indexable')"
            : "cast(published_snapshot -> 'is_indexable' as text)";
        $pages->select('id', 'published_slug as slug')->selectRaw('? as kind, null as brand_slug', ['pages'])
            ->addSelect('published_at')->selectRaw($indexableFlag.' as indexable_flag')
            ->selectRaw('null as canonical_path, null as robots');

        $collections = ProductCollection::query()->published()
            ->select('id', 'slug')->selectRaw('? as kind', ['collections'])
            ->withAggregate('brand as brand_slug', 'slug')
            ->selectRaw('null as published_at, null as indexable_flag, null as canonical_path, null as robots');

        // A single statement reads all five projections from the same database snapshot.
        /** @var Collection<int, SitemapRow> $entries */
        $entries = $pages->toBase()
            ->unionAll($this->catalogEntries('catalog', $this->catalog->scope([])))
            ->unionAll($this->catalogEntries('categories', Category::query()->where('is_active', true)))
            ->unionAll($this->catalogEntries('brands', Brand::query()->where('is_active', true)))
            ->unionAll($collections->toBase())
            ->orderBy('kind')->orderBy('id')->get();

        return $entries->map($this->project(...));
    }

    /** @param SitemapRow $row */
    private function project(object $row): SitemapEntry
    {
        if ($row->slug === null || ($row->kind === 'collections' && $row->brand_slug === null)) {
            throw new UnexpectedValueException('A public sitemap entry is missing its address.');
        }

        return new SitemapEntry(
            kind: $row->kind,
            slug: $row->slug,
            brandSlug: $row->brand_slug,
            publishedAt: $row->published_at,
            isIndexable: $row->indexable_flag !== 'false',
            canonicalPath: $row->canonical_path,
            robots: $row->robots,
        );
    }

    /**
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     */
    private function catalogEntries(string $kind, Builder $query): SqlBuilder
    {
        return $query->select('id', 'slug')
            ->selectRaw('? as kind, null as brand_slug, null as published_at, null as indexable_flag', [$kind])
            ->withAggregate('seoMetadata as canonical_path', 'canonical_path')
            ->withAggregate('seoMetadata as robots', 'robots')
            ->toBase();
    }
}
