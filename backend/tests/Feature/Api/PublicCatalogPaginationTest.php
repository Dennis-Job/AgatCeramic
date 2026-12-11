<?php

namespace Tests\Feature\Api;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicCatalogPaginationTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalog_pagination_on_first_last_and_empty_pages(): void
    {
        $category = Category::factory()->create(['slug' => 'pagination']);
        Product::factory()->for($category)->count(25)->create(['brand_id' => null]);

        $first = $this->getJson('/api/v1/catalog?category=pagination&include_filters=1')
            ->assertOk()->assertJsonCount(24, 'data')
            ->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 24)->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.from', 1)->assertJsonPath('meta.to', 24)
            ->assertJsonPath('meta.active_category.slug', 'pagination')
            ->assertJsonPath('links.prev', null)
            ->assertJsonPath('meta.links.1.active', true);
        self::assertStringContainsString('category=pagination&include_filters=1&page=2', $first->json('links.next'));

        $last = $this->getJson($first->json('links.next'))
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.current_page', 2)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 24)->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.from', 25)->assertJsonPath('meta.to', 25)
            ->assertJsonPath('links.next', null)
            ->assertJsonPath('links.prev', $first->json('links.first'));

        $empty = $this->getJson('/api/v1/catalog?category=no-matches')
            ->assertOk()->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.last_page', 1)
            ->assertJsonPath('meta.per_page', 24)->assertJsonPath('meta.total', 0)
            ->assertJsonPath('meta.from', null)->assertJsonPath('meta.to', null)
            ->assertJsonPath('meta.active_category', null)
            ->assertJsonPath('links.next', null)->assertJsonPath('links.prev', null);

        $pastEnd = $this->getJson('/api/v1/catalog?category=pagination&page=3')
            ->assertOk()->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.current_page', 3)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.total', 25)
            ->assertJsonPath('meta.from', null)->assertJsonPath('meta.to', null)
            ->assertJsonPath('links.next', null)
            ->assertJsonPath('links.prev', url('/api/v1/catalog').'?category=pagination&page=2');

        $spec = json_decode((string) file_get_contents(base_path('../docs/openapi.json')), true, flags: JSON_THROW_ON_ERROR);
        $pagination = $spec['components']['schemas']['PublicCatalogCollection']['properties'];

        foreach (['links', 'meta'] as $field) {
            self::assertArrayHasKey('required', $pagination[$field], "Undocumented pagination fields in {$field}");
            foreach ([$first, $last, $empty, $pastEnd] as $response) {
                self::assertEqualsCanonicalizing($pagination[$field]['required'], array_keys($response->json($field)));
            }
        }
    }
}
