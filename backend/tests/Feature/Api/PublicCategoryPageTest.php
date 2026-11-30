<?php

namespace Tests\Feature\Api;

use App\Models\Category;
use App\Models\Media;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PublicCategoryPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_category_profile_publishes_its_image_and_managed_seo(): void
    {
        $image = $this->image('tiles');
        $category = Category::factory()->create([
            'name' => 'Плитка', 'slug' => 'tile', 'description' => 'Керамическая плитка', 'image_id' => $image->id,
        ]);
        $category->seoMetadata()->create(['title' => 'SEO плитки', 'canonical_path' => '/catalog']);

        $this->getJson('/api/v1/categories/tile')->assertOk()->assertExactJson(['data' => [
            'id' => $category->id, 'name' => 'Плитка', 'slug' => 'tile', 'description' => 'Керамическая плитка',
            'image_url' => Storage::disk('public')->url($image->path),
            'seo' => ['title' => 'SEO плитки', 'description' => null, 'og_title' => null, 'og_description' => null, 'og_image_url' => null, 'canonical_path' => '/catalog', 'robots' => null],
        ]]);
    }

    public function test_inactive_and_unknown_categories_are_hidden_and_only_public_images_are_returned(): void
    {
        Category::factory()->create(['slug' => 'disabled', 'is_active' => false]);
        foreach (['disabled', 'unknown', 'invalid_slug'] as $slug) {
            $this->getJson('/api/v1/categories/'.$slug)->assertNotFound();
        }

        $active = Category::factory()->create(['slug' => 'empty']);
        foreach (['private' => ['disk' => 'local'], 'document' => ['kind' => 'document'], 'nonimage' => ['mime_type' => 'text/html']] as $slug => $overrides) {
            $active->update(['image_id' => $this->image($slug, $overrides)->id]);
            $this->getJson('/api/v1/categories/empty')->assertOk()->assertJsonPath('data.image_url', null)
                ->assertJsonPath('data.seo.canonical_path', null);
        }
    }

    public function test_category_listing_paginates_all_active_categories_and_exposes_canonical_overrides(): void
    {
        $categories = collect(range(1, 27))->map(fn (int $index) => Category::factory()->create([
            'name' => 'Category', 'slug' => 'category-'.$index, 'description' => null,
        ]));
        $categories[25]->seoMetadata()->create(['canonical_path' => '/catalog']);
        $hiddenParent = Category::factory()->create(['name' => 'A disabled category', 'slug' => 'disabled', 'is_active' => false]);
        $categories[26]->update(['parent_id' => $hiddenParent->id]);

        $this->getJson('/api/v1/categories')->assertOk()->assertJsonCount(25, 'data')
            ->assertJsonPath('data.0.id', $categories[0]->id)->assertJsonPath('data.0.canonical_path', null)
            ->assertJsonMissingPath('data.0.seo')->assertJsonPath('data.24.id', $categories[24]->id)
            ->assertJsonPath('meta.total', 27)->assertJsonPath('meta.last_page', 2);
        $this->getJson('/api/v1/categories?page=2')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.slug', 'category-26')->assertJsonPath('data.0.canonical_path', '/catalog')
            ->assertJsonPath('data.1.slug', 'category-27');
        foreach (['0', 'abc'] as $invalidPage) {
            $this->getJson('/api/v1/categories?page='.$invalidPage)->assertUnprocessable();
        }
        $this->getJson('/api/v1/categories?page[]=1')->assertUnprocessable();
    }

    /** @param array<string, mixed> $overrides */
    private function image(string $slug, array $overrides = []): Media
    {
        return Media::query()->create([
            'kind' => 'image', 'disk' => 'public', 'path' => 'media/'.$slug.'.webp', 'mime_type' => 'image/webp',
            'size' => 12, 'title' => 'Категория', 'alt' => 'Плитка', ...$overrides,
        ]);
    }
}
