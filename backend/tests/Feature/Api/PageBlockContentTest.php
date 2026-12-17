<?php

namespace Tests\Feature\Api;

use App\Models\Attribute;
use App\Models\Brand;
use App\Models\Category;
use App\Models\HomePage;
use App\Models\Media;
use App\Models\Page;
use App\Models\Product;
use App\Models\Role;
use App\Models\Slider;
use App\Models\User;
use App\Services\MediaManagementService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class PageBlockContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_about_page_editor_can_save_a_slider_with_empty_body_and_default_seo(): void
    {
        $actor = $this->manager();
        $page = Page::query()->where('slug', 'about')->sole();
        $slider = Slider::query()->create(['name' => 'О нас', 'slug' => 'about-slider', 'is_published' => true]);
        $original = $this->getJson('/api/v1/pages/about')->assertOk()->json('data.blocks');
        $payload = $this->actingAs($actor)->getJson('/api/v1/admin/pages/'.$page->id)->assertOk()->json('data');
        $blocks = [...$payload['blocks'], ['id' => 'hero-about', 'type' => 'hero', 'enabled' => true, 'data' => ['slider_id' => $slider->id]]];

        $this->patchJson('/api/v1/admin/pages/'.$page->id, [
            'title' => $payload['title'], 'slug' => $payload['slug'], 'body' => $payload['body'],
            'blocks' => $blocks, 'seo' => $payload['seo'],
        ])->assertOk()->assertJsonPath('data.body', '')->assertJsonPath('data.seo.description', '')
            ->assertJsonPath('data.seo.og_description', '')->assertJsonPath('data.blocks', $blocks);

        $this->getJson('/api/v1/pages/about')->assertJsonPath('data.blocks', $original);
        $this->postJson('/api/v1/admin/pages/'.$page->id.'/publish')->assertOk();
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonPath('data.blocks.1.data.slider_id', $slider->id);
    }

    public function test_page_editor_can_create_and_clear_optional_text_without_weakening_validation(): void
    {
        $this->actingAs($this->manager());
        $blocks = [
            ['id' => 'text', 'type' => 'text', 'enabled' => true, 'data' => ['title' => 'Текст', 'body' => '']],
            ['id' => 'catalog', 'type' => 'catalog', 'enabled' => true, 'data' => ['title' => 'Каталог', 'description' => '']],
        ];
        $seo = ['title' => 'Страница', 'description' => '', 'og_title' => '', 'og_description' => '', 'og_image_url' => '', 'og_image_media_id' => null];
        $id = $this->postJson('/api/v1/admin/pages', [
            'title' => 'Страница', 'slug' => 'empty-text', 'body' => '', 'blocks' => $blocks, 'seo' => $seo,
        ])->assertCreated()->assertJsonPath('data.body', '')->assertJsonPath('data.blocks', $blocks)
            ->assertJsonPath('data.seo.og_title', '')->assertJsonPath('data.seo.og_image_url', null)->json('data.id');

        $url = '/api/v1/admin/pages/'.$id;
        $this->patchJson($url, ['body' => 'Текст'])->assertOk();
        $this->patchJson($url, ['body' => ''])->assertOk()->assertJsonPath('data.body', '');
        $emptyBlocks = $blocks;
        $emptyBlocks[0]['data']['body'] = null;
        $emptyBlocks[1]['data']['description'] = null;
        $this->patchJson($url, ['body' => null, 'blocks' => $emptyBlocks, 'seo' => [
            ...$seo, 'description' => null, 'og_title' => null, 'og_description' => null,
        ]])->assertOk()->assertJsonPath('data.body', '')->assertJsonPath('data.blocks', $blocks)
            ->assertJsonPath('data.seo.description', '')->assertJsonPath('data.seo.og_title', '')->assertJsonPath('data.seo.og_description', '');
        $this->patchJson($url, ['title' => ''])->assertUnprocessable()->assertJsonValidationErrors('title', 'error.details');
        $this->patchJson($url, ['body' => []])->assertUnprocessable()->assertJsonValidationErrors('body', 'error.details');
        $this->patchJson($url, ['seo' => [...$seo, 'description' => 123]])->assertUnprocessable()->assertJsonValidationErrors('seo.description', 'error.details');
        $this->patchJson($url, ['seo' => ['title' => 'Страница']])->assertUnprocessable()->assertJsonValidationErrors('seo.description', 'error.details');
        unset($blocks[0]['data']['body']);
        $this->patchJson($url, ['blocks' => $blocks])->assertUnprocessable()->assertJsonValidationErrors('blocks.0.data.body', 'error.details');
        $this->postJson('/api/v1/admin/pages', ['title' => 'Без текста', 'slug' => 'missing-text', 'body' => ''])
            ->assertUnprocessable()->assertJsonValidationErrors('body', 'error.details');
    }

    public function test_drafts_do_not_change_public_snapshot_until_explicit_publication(): void
    {
        $actor = $this->manager();
        $page = Page::query()->where('slug', 'about')->sole();
        $original = $this->getJson('/api/v1/pages/about')->assertOk()->json('data');
        $blocks = [
            ['id' => 'second', 'type' => 'text', 'enabled' => false, 'data' => ['title' => 'Второй', 'body' => 'Два']],
            ['id' => 'first', 'type' => 'text', 'enabled' => true, 'data' => ['title' => 'Первый', 'body' => '<script>unsafe()</script>Текст']],
        ];
        $this->actingAs($actor)->patchJson('/api/v1/admin/pages/'.$page->id, ['title' => 'Черновик', 'blocks' => $blocks])
            ->assertOk()->assertJsonPath('data.has_unpublished_changes', true)->assertJsonPath('data.blocks.0.id', 'second');
        $this->getJson('/api/v1/pages/about')->assertJsonPath('data.title', $original['title'])->assertJsonPath('data.blocks', $original['blocks'])
            ->assertJsonMissingPath('data.has_unpublished_changes')->assertJsonMissingPath('data.published_snapshot');
        $this->actingAs($actor)->postJson('/api/v1/admin/pages/'.$page->id.'/publish')->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/pages/about')->assertJsonPath('data.title', 'Черновик')->assertJsonPath('data.blocks', [$blocks[1]]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'page.published', 'entity_id' => $page->id]);
        $this->actingAs($actor)->patchJson('/api/v1/admin/pages/'.$page->id, ['is_published' => false])->assertOk();
        $this->getJson('/api/v1/pages/about')->assertNotFound();
        $this->actingAs($actor)->patchJson('/api/v1/admin/pages/'.$page->id, ['is_published' => true])->assertUnprocessable();
    }

    public function test_formatted_text_survives_draft_preview_and_publication_and_keeps_a_plain_fallback(): void
    {
        $this->actingAs($this->manager());
        $id = $this->postJson('/api/v1/admin/pages', [
            'title' => 'Условия', 'slug' => 'formatted-terms', 'body' => 'Старый текст',
        ])->assertCreated()->json('data.id');
        $url = '/api/v1/admin/pages/'.$id;
        $this->postJson($url.'/publish')->assertOk();
        $content = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'attrs' => ['textAlign' => 'right'], 'content' => [
                ['type' => 'text', 'text' => 'Условия '],
                ['type' => 'text', 'text' => 'доставки', 'marks' => [['type' => 'bold']]],
                ['type' => 'text', 'text' => ' и '],
                ['type' => 'text', 'text' => 'контакты', 'marks' => [['type' => 'link', 'attrs' => ['href' => '/contacts']]]],
            ]],
        ]];
        $block = ['id' => 'body', 'type' => 'text', 'enabled' => true, 'data' => [
            'title' => 'Условия', 'body' => 'Временный текст', 'content' => $content,
        ]];
        $this->patchJson($url, ['blocks' => [$block]])->assertOk()
            ->assertJsonPath('data.blocks.0.data.body', 'Условия доставки и контакты')
            ->assertJsonPath('data.blocks.0.data.content', $content);
        $this->getJson('/api/v1/admin/content-preview/formatted-terms')->assertOk()
            ->assertJsonPath('data.page.blocks.0.data.content', $content);
        $this->getJson('/api/v1/pages/formatted-terms')->assertOk()
            ->assertJsonPath('data.blocks.0.data.body', 'Старый текст')
            ->assertJsonMissingPath('data.blocks.0.data.content');
        $this->postJson($url.'/publish')->assertOk();
        $this->getJson('/api/v1/pages/formatted-terms')->assertOk()
            ->assertJsonPath('data.blocks.0.data.content', $content);

        $block['data']['content']['content'][0]['content'][3]['marks'][0]['attrs']['href'] = 'javascript:alert(1)';
        $this->patchJson($url, ['blocks' => [$block]])->assertUnprocessable()
            ->assertJsonValidationErrors('blocks.0.data.content', 'error.details');
        $block['data']['content'] = '';
        $this->patchJson($url, ['blocks' => [$block]])->assertUnprocessable()
            ->assertJsonValidationErrors('blocks.0.data.content', 'error.details');
        $block['data']['content'] = ['type' => 'doc', 'content' => [['type' => 'paragraph']]];
        $this->patchJson($url, ['blocks' => [$block]])->assertOk()
            ->assertJsonPath('data.blocks.0.data.body', '');
        $this->patchJson($url, ['body' => 'Новый обычный текст'])->assertOk()
            ->assertJsonPath('data.blocks.0.data.body', 'Новый обычный текст')
            ->assertJsonMissingPath('data.blocks.0.data.content');
    }

    public function test_accordion_sections_keep_their_order_and_formatting_through_preview_and_publication(): void
    {
        $this->actingAs($this->manager());
        $page = Page::query()->where('slug', 'about')->sole();
        $base = '/api/v1/admin/pages/'.$page->id;
        $original = $this->getJson('/api/v1/pages/about')->assertOk()->json('data.blocks');
        $content = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'content' => [
                ['type' => 'text', 'text' => 'Условия '],
                ['type' => 'text', 'text' => 'доставки', 'marks' => [['type' => 'bold']]],
                ['type' => 'text', 'text' => ' в магазине'],
            ]],
        ]];
        $first = ['id' => 'b5aad856-f076-46db-903d-cb3893956fca', 'title' => 'Доставка', 'content' => $content];
        $second = ['id' => '25e854ef-70ea-49c7-9e50-964ea71c4540', 'title' => 'Оплата', 'content' => $content];
        $blocks = [
            ['id' => 'accordion-top', 'type' => 'accordion', 'enabled' => true, 'data' => ['title' => '', 'items' => [$second, $first]]],
            ['id' => 'accordion-bottom', 'type' => 'accordion', 'enabled' => false, 'data' => ['title' => 'Дополнительно', 'items' => [$first]]],
        ];
        $this->patchJson($base, ['blocks' => $blocks])->assertOk()->assertJsonPath('data.blocks', $blocks);
        $this->getJson('/api/v1/admin/content-preview/about')->assertOk()->assertJsonPath('data.page.blocks', [$blocks[0]]);
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonPath('data.blocks', $original);
        $this->postJson($base.'/publish')->assertOk();
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonPath('data.blocks', [$blocks[0]]);

        $invalid = $blocks[0];
        $invalid['data']['items'] = [$first, $first];
        $this->patchJson($base, ['blocks' => [$invalid]])->assertUnprocessable()
            ->assertJsonValidationErrors('blocks.0.data.items.1.id', 'error.details');
        $invalid['data']['items'] = [$first];
        $invalid['data']['items'][0]['content']['content'][0]['content'][1]['marks'] = [
            ['type' => 'link', 'attrs' => ['href' => 'javascript:alert(1)']],
        ];
        $this->patchJson($base, ['blocks' => [$invalid]])->assertUnprocessable()
            ->assertJsonValidationErrors('blocks.0.data.items.0.content', 'error.details');
        $invalid['data']['items'] = [];
        $this->patchJson($base, ['blocks' => [$invalid]])->assertUnprocessable()
            ->assertJsonValidationErrors('blocks.0.data.items', 'error.details');
        $this->actingAs($this->manager('analyst'))->patchJson($base, ['blocks' => $blocks])->assertForbidden();
    }

    public function test_blocks_reject_unknown_types_unknown_fields_duplicates_unsafe_links_and_unavailable_media(): void
    {
        $actor = $this->manager();
        $page = Page::query()->where('slug', 'home')->sole();
        $base = '/api/v1/admin/pages/'.$page->id;
        $this->actingAs($actor)->patchJson($base, ['blocks' => [['id' => 'bad', 'type' => 'html', 'enabled' => true, 'data' => []]]])->assertUnprocessable();
        $this->actingAs($actor)->patchJson($base, ['unknown' => true])->assertUnprocessable();
        $block = ['id' => 'stores', 'type' => 'stores', 'enabled' => true, 'data' => ['title' => 'Магазины', 'html' => 'bad']];
        $this->actingAs($actor)->patchJson($base, ['blocks' => [$block]])->assertUnprocessable();
        unset($block['data']['html']);
        $duplicate = $block;
        $duplicate['id'] = 'other-stores';
        $this->actingAs($actor)->patchJson($base, ['blocks' => [$block, $duplicate]])->assertUnprocessable();
        $promo = HomePage::query()->findOrFail(1)->content['promo'];
        $promo['link_url'] = 'javascript:alert(1)';
        $this->actingAs($actor)->patchJson($base, ['blocks' => [['id' => 'promo', 'type' => 'promo', 'enabled' => true, 'data' => $promo]]])->assertUnprocessable();
        $about = HomePage::query()->findOrFail(1)->content['about'];
        $about['image_media_id'] = 999999;
        $this->actingAs($actor)->patchJson($base, ['blocks' => [['id' => 'about', 'type' => 'about', 'enabled' => true, 'data' => $about]]])->assertUnprocessable();
        $analyst = $this->manager('analyst');
        $this->actingAs($analyst)->postJson($base.'/publish')->assertForbidden();
        $this->actingAs($actor)->deleteJson($base)->assertUnprocessable();
        $this->actingAs($actor)->patchJson($base, ['slug' => 'changed-home'])->assertUnprocessable();
    }

    public function test_both_draft_and_published_images_are_protected_from_deletion(): void
    {
        $actor = $this->manager();
        $media = Media::query()->create(['kind' => 'image', 'disk' => 'public', 'path' => 'media/about.webp', 'mime_type' => 'image/webp', 'size' => 12, 'title' => 'О нас']);
        $page = Page::query()->where('slug', 'about')->sole();
        $about = HomePage::query()->findOrFail(1)->content['about'];
        $about['image_media_id'] = $media->id;
        $this->actingAs($actor)->patchJson('/api/v1/admin/pages/'.$page->id, ['blocks' => [['id' => 'about', 'type' => 'about', 'enabled' => true, 'data' => $about]]])->assertOk();
        $this->assertMediaProtected($actor, $media);
        $this->actingAs($actor)->postJson('/api/v1/admin/pages/'.$page->id.'/publish')->assertOk();
        $this->actingAs($actor)->patchJson('/api/v1/admin/pages/'.$page->id, ['blocks' => []])->assertOk();
        $this->assertMediaProtected($actor, $media);
        $this->actingAs($actor)->postJson('/api/v1/admin/pages/'.$page->id.'/publish')->assertOk();
        app(MediaManagementService::class)->delete($actor, $media);
        $this->assertDatabaseMissing('media', ['id' => $media->id]);
    }

    public function test_catalog_has_only_active_domain_data_and_public_projection(): void
    {
        $category = Category::factory()->create(['is_active' => true]);
        $hidden = Category::factory()->create(['is_active' => false]);
        $product = Product::factory()->create(['category_id' => $category->id, 'is_active' => true]);
        Product::factory()->create(['category_id' => $category->id, 'is_active' => false]);
        Product::factory()->create(['category_id' => $hidden->id, 'is_active' => true]);
        $this->getJson('/api/v1/catalog')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $product->id)
            ->assertJsonCount(1, 'categories')->assertJsonMissingPath('data.0.sku')->assertJsonMissingPath('data.0.stock_quantity')
            ->assertJsonPath('meta.per_page', 24);
    }

    public function test_content_picker_reads_primary_image_without_copying_into_media_library(): void
    {
        Storage::fake('public');
        $actor = $this->manager();
        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create([
            'category_id' => $category->id, 'name' => 'Wood tiles', 'sku' => 'WOOD-41',
            'article_number' => 'DEMO-41', 'price' => '1490.50', 'is_active' => true,
        ]);
        $source = $product->images()->create([
            'disk' => 'public', 'path' => 'product-images/wood.webp', 'mime_type' => 'image/webp',
            'size' => 6, 'alt' => 'Фактура дерева', 'is_primary' => true, 'sort_order' => 0,
        ]);
        Storage::disk('public')->put($source->path, 'pixels');

        $picker = '/api/v1/admin/content/catalog-products';
        $mediaBefore = Media::query()->count();
        $this->actingAs($actor)->getJson($picker.'?search=demo-41&per_page=1')
            ->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.sku', $product->sku)
            ->assertJsonPath('data.0.price', '1490.50')
            ->assertJsonPath('data.0.image_url', Storage::disk('public')->url($source->path))
            ->assertJsonPath('data.0.image_alt', 'Фактура дерева')
            ->assertJsonMissingPath('data.0.image_media_id')
            ->assertJsonMissingPath('data.0.stock_quantity')
            ->assertJsonPath('meta.per_page', 1);
        $this->getJson($picker.'?ids[]='.$product->id)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $product->id)->assertJsonPath('meta.per_page', 100);
        self::assertSame($mediaBefore, Media::query()->count());
        self::assertSame([$source->path], Storage::disk('public')->allFiles());
    }

    public function test_content_picker_filters_public_scope_and_requires_content_access_and_search(): void
    {
        $category = Category::factory()->create(['is_active' => true]);
        $inactiveCategory = Category::factory()->create(['is_active' => false]);
        $active = Product::factory()->create(['name' => 'Tiles active', 'category_id' => $category->id, 'is_active' => true]);
        $hidden = Product::factory()->create(['name' => 'Tiles inactive', 'category_id' => $category->id, 'is_active' => false]);
        Product::factory()->create(['name' => 'Tiles category', 'category_id' => $inactiveCategory->id, 'is_active' => true]);
        $picker = '/api/v1/admin/content/catalog-products';
        $this->getJson($picker.'?search=tiles')->assertUnauthorized();
        $this->actingAs($this->manager('analyst'))->getJson($picker.'?search=tiles')->assertForbidden();
        $this->getJson($picker.'?ids[]='.$active->id)->assertForbidden();
        $this->actingAs($this->manager())->getJson($picker.'?search=t')
            ->assertUnprocessable()->assertJsonValidationErrors('search', 'error.details');
        $this->getJson($picker.'?search=tiles')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $active->id);
        $this->getJson($picker.'?ids[]='.$hidden->id.'&ids[]='.$active->id)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $active->id);
        $this->getJson($picker.'?ids[]=0')->assertUnprocessable()
            ->assertJsonValidationErrors('ids.0', 'error.details');
        $this->getJson($picker.'?search=tiles&ids[]='.$active->id)->assertUnprocessable()
            ->assertJsonValidationErrors('search', 'error.details');
        $this->getJson($picker)->assertUnprocessable()->assertJsonValidationErrors('search', 'error.details');
    }

    public function test_mini_catalog_enforces_nine_cards_per_tab_and_validates_references(): void
    {
        $cards = array_map(fn (int $id): array => [
            'id' => (string) Str::uuid(), 'product_id' => $id,
        ], range(1, 10));
        $page = Page::query()->where('slug', 'home')->sole();
        $url = '/api/v1/admin/pages/'.$page->id;
        $this->actingAs($this->manager())->patchJson($url, ['blocks' => [$this->miniCatalog($cards)]])
            ->assertUnprocessable()->assertJsonValidationErrors('blocks.0.data.tabs.0.items', 'error.details');
        $block = $this->miniCatalog(array_slice($cards, 0, 9));
        $block['data']['tabs'][] = [
            'id' => (string) Str::uuid(), 'title' => 'Другая подборка', 'items' => [$cards[9]],
        ];
        $this->patchJson($url, ['blocks' => [$block]])->assertOk()
            ->assertJsonPath('data.blocks.0.data.tabs', $block['data']['tabs']);

        $block['data']['tabs'][0]['items'][0]['product_id'] = -1;
        $block['data']['tabs'][0]['items'][1]['image_url'] = 'javascript:alert(1)';
        $this->patchJson($url, ['blocks' => [$block]])->assertUnprocessable()
            ->assertJsonValidationErrors(['blocks.0.data.tabs.0.items.0.product_id', 'blocks.0.data.tabs.0.items.1.image_url'], 'error.details');
    }

    public function test_mini_catalog_renders_live_catalog_cards_and_preserves_saved_references(): void
    {
        $category = Category::factory()->create(['is_active' => true]);
        $brand = Brand::factory()->create();
        $size = Attribute::factory()->create(['slug' => 'razmer', 'type' => 'select', 'unit' => 'мм']);
        $size->options()->create(['value' => 'square', 'label' => '300×300']);
        $product = Product::factory()->create([
            'category_id' => $category->id, 'brand_id' => $brand->id, 'slug' => 'live-tile', 'price' => '1290.00', 'old_price' => '1490.00',
            'stock_quantity' => 4, 'is_active' => true, 'is_on_sale' => true,
        ]);
        $product->attributeValues()->create(['attribute_id' => $size->id, 'value' => 'square']);
        $second = Product::factory()->create(['category_id' => $category->id, 'is_active' => true]);
        $image = $product->images()->create([
            'disk' => 'public', 'path' => 'product-images/wood.webp', 'mime_type' => 'image/webp',
            'size' => 6, 'alt' => 'Фактура дерева', 'is_primary' => true, 'sort_order' => 0,
        ]);
        $card = [
            'id' => (string) Str::uuid(), 'name' => 'Рекламное название', 'price' => 'Цена акции',
            'image_url' => '/images/promo.webp', 'image_media_id' => null, 'image_alt' => '',
        ];
        $block = $this->miniCatalog([
            ['id' => (string) Str::uuid(), 'product_id' => $second->id],
            [...$card, 'product_id' => $product->id],
            [...$card, 'id' => (string) Str::uuid()],
            ['id' => (string) Str::uuid(), 'product_id' => 999999],
            ['id' => (string) Str::uuid(), 'product_id' => $product->id],
        ]);
        $page = Page::query()->where('slug', 'about')->sole();
        $url = '/api/v1/admin/pages/'.$page->id;
        $this->actingAs($this->manager())->patchJson($url, ['blocks' => [$block]])->assertOk()
            ->assertJsonPath('data.blocks.0.data.tabs.0.items', $block['data']['tabs'][0]['items']);
        $items = 'data.blocks.0.data.tabs.0.items';
        $this->getJson('/api/v1/admin/content-preview/about')->assertOk()
            ->assertJsonPath('data.page.blocks.0.data.tabs.0.items.1.slug', 'live-tile');
        $this->postJson($url.'/publish')->assertOk();
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonCount(2, $items)
            ->assertJsonPath($items.'.0.id', $second->id)
            ->assertJsonPath($items.'.1.id', $product->id)
            ->assertJsonPath($items.'.1.name', $product->name)
            ->assertJsonPath($items.'.1.price', '1290.00')
            ->assertJsonPath($items.'.1.old_price', '1490.00')
            ->assertJsonPath($items.'.1.image_url', Storage::disk('public')->url($image->path))
            ->assertJsonPath($items.'.1.brand.name', $brand->name)
            ->assertJsonPath($items.'.1.category.name', $category->name)
            ->assertJsonPath($items.'.1.size', '300×300 мм')
            ->assertJsonPath($items.'.1.in_stock', true)
            ->assertJsonPath($items.'.1.is_on_sale', true)
            ->assertJsonMissingPath($items.'.1.product_id');

        $product->update(['slug' => 'moved-tile', 'name' => 'Новое название', 'price' => '1190.00', 'stock_quantity' => 0]);
        $image->update(['path' => 'product-images/new.webp']);
        $this->getJson('/api/v1/pages/about')->assertOk()
            ->assertJsonPath($items.'.1.slug', 'moved-tile')
            ->assertJsonPath($items.'.1.name', 'Новое название')
            ->assertJsonPath($items.'.1.image_url', Storage::disk('public')->url($image->path))
            ->assertJsonPath($items.'.1.price', '1190.00')
            ->assertJsonPath($items.'.1.in_stock', false);
        $category->update(['is_active' => false]);
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonCount(0, $items);
        $product->delete();
        $this->patchJson($url, ['blocks' => [$block]])->assertOk();
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonCount(0, $items);
    }

    public function test_home_mini_catalog_serializes_the_same_public_cards_in_page_list_and_preview(): void
    {
        $category = Category::factory()->create(['is_active' => true]);
        $product = Product::factory()->create(['category_id' => $category->id, 'is_active' => true, 'price' => '2450.00']);
        $block = $this->miniCatalog([['id' => (string) Str::uuid(), 'product_id' => $product->id]]);
        $home = Page::query()->where('slug', 'home')->sole();
        $url = '/api/v1/admin/pages/'.$home->id;
        $this->actingAs($this->manager())->patchJson($url, ['blocks' => [$block]])->assertOk();
        $this->postJson($url.'/publish')->assertOk();

        $path = 'blocks.0.data.tabs.0.items.0';
        $expected = $this->getJson('/api/v1/home-page')->assertOk()
            ->assertJsonPath('data.'.$path.'.id', $product->id)
            ->assertJsonPath('data.'.$path.'.price', '2450.00')
            ->assertJsonMissingPath('data.'.$path.'.product_id')
            ->assertJsonMissingPath('data.'.$path.'.sku')
            ->json('data.'.$path);
        $this->getJson('/api/v1/admin/content-preview/home')->assertOk()
            ->assertJsonPath('data.page.'.$path, $expected);

        $listed = collect($this->getJson('/api/v1/pages')->assertOk()->json('data'))->firstWhere('id', $home->id);
        $this->assertSame($expected, data_get($listed, $path));
    }

    /** @param list<array<string, mixed>> $cards
     * @return array<string, mixed>
     */
    private function miniCatalog(array $cards): array
    {
        return [
            'id' => 'catalog', 'type' => 'catalog', 'enabled' => true,
            'data' => [
                'title' => 'Подборка', 'description' => '',
                'tabs' => [['id' => (string) Str::uuid(), 'title' => 'Плитка', 'items' => $cards]],
            ],
        ];
    }

    public function test_draft_slug_does_not_move_the_published_url_or_release_it_for_other_pages(): void
    {
        $actor = $this->manager();
        $id = $this->actingAs($actor)->postJson('/api/v1/admin/pages', ['title' => 'Доставка', 'slug' => 'test-delivery', 'body' => 'Условия'])->assertCreated()->json('data.id');
        $this->postJson('/api/v1/admin/pages/'.$id.'/publish')->assertOk();
        $this->patchJson('/api/v1/admin/pages/'.$id, ['slug' => 'shipping'])->assertOk();
        $this->getJson('/api/v1/pages/test-delivery')->assertOk()->assertJsonPath('data.slug', 'test-delivery');
        $this->getJson('/api/v1/pages/shipping')->assertNotFound();
        $this->postJson('/api/v1/admin/pages', ['title' => 'Другой текст', 'slug' => 'test-delivery', 'body' => 'Текст'])->assertUnprocessable();
        $this->postJson('/api/v1/admin/pages/'.$id.'/publish')->assertOk();
        $this->getJson('/api/v1/pages/test-delivery')->assertNotFound();
        $this->getJson('/api/v1/pages/shipping')->assertOk();
    }

    public function test_layout_draft_is_isolated_and_published_logo_media_remains_protected(): void
    {
        $actor = $this->manager();
        $first = Media::query()->create(['kind' => 'image', 'disk' => 'public', 'path' => 'media/first.webp', 'mime_type' => 'image/webp', 'size' => 12, 'title' => 'Первый логотип']);
        $second = Media::query()->create(['kind' => 'image', 'disk' => 'public', 'path' => 'media/second.webp', 'mime_type' => 'image/webp', 'size' => 12, 'title' => 'Второй логотип']);
        $header = $this->actingAs($actor)->getJson('/api/v1/admin/home-page')->json('data.header');
        unset($header['logo_url']);
        $header['logo_media_id'] = $first->id;
        $this->patchJson('/api/v1/admin/home-page', ['header' => $header])->assertOk();
        $this->postJson('/api/v1/admin/site-appearance/publish')->assertOk();
        $header['logo_media_id'] = $second->id;
        $footer = $this->getJson('/api/v1/admin/home-page')->json('data.footer');
        $oldTagline = $footer['tagline'];
        $footer['tagline'] = 'Новый черновик подвала';
        $this->patchJson('/api/v1/admin/home-page', ['header' => $header, 'footer' => $footer])->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.footer.tagline', $oldTagline)->assertJsonPath('data.header.logo_media_id', $first->id);
        $this->assertMediaProtected($actor, $first);
        $this->postJson('/api/v1/admin/site-appearance/publish')->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.footer.tagline', 'Новый черновик подвала')->assertJsonPath('data.header.logo_media_id', $second->id);
        app(MediaManagementService::class)->delete($actor, $first);
        $this->assertDatabaseMissing('media', ['id' => $first->id]);
    }

    public function test_additive_migration_preserves_existing_page_and_home_data(): void
    {
        $migration = require database_path('migrations/2026_09_30_120000_add_page_content_snapshots.php');
        Schema::drop('page_media');
        Schema::table('pages', function (Blueprint $table): void {
            $table->dropUnique(['published_slug']);
            $table->dropColumn(['blocks', 'seo', 'published_snapshot', 'published_at', 'published_slug', 'site_layout']);
        });
        DB::table('pages')->delete();
        DB::table('pages')->insert(['title' => 'Существующая история', 'slug' => 'about', 'body' => 'Старый текст', 'is_published' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('pages')->insert(['title' => 'Старый черновик главной', 'slug' => 'home', 'body' => 'Секретный черновик', 'is_published' => false, 'created_at' => now(), 'updated_at' => now()]);
        $home = HomePage::query()->findOrFail(1);
        $content = $home->content;
        $content['promo']['title'] = 'Сохранённая акция';
        $home->setAttribute('content', $content)->save();
        $migration->up();
        $this->getJson('/api/v1/pages/about')->assertOk()->assertJsonPath('data.title', 'Существующая история')->assertJsonPath('data.body', 'Старый текст');
        $this->getJson('/api/v1/home-page')->assertOk()->assertJsonPath('data.promo.title', 'Сохранённая акция');
        $this->getJson('/api/v1/pages/home')->assertOk()->assertJsonPath('data.body', '')->assertJsonCount(7, 'data.blocks');
        $homePage = Page::query()->where('slug', 'home')->sole();
        self::assertSame('Секретный черновик', $homePage->body);
        self::assertSame('Секретный черновик', $homePage->blocks[7]['data']['body']);
        $this->assertDatabaseCount('pages', 4);
    }

    private function assertMediaProtected(User $actor, Media $media): void
    {
        try {
            app(MediaManagementService::class)->delete($actor, $media);
            self::fail('Page image must be protected from deletion.');
        } catch (ValidationException $exception) {
            self::assertArrayHasKey('media', $exception->errors());
        }
    }

    private function manager(string $slug = 'content-manager'): User
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
