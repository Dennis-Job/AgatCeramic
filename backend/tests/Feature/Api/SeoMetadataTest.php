<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Media;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SeoMetadataTest extends TestCase
{
    use RefreshDatabase;

    private const EMPTY_METADATA = [
        'title' => null, 'description' => null, 'og_title' => null,
        'og_description' => null, 'og_image_media_id' => null,
    ];

    public function test_editor_distinguishes_storefront_defaults_from_saved_overrides(): void
    {
        $media = $this->media('brand-cover');
        $brand = Brand::factory()->create(['slug' => 'atlas', 'name' => 'Atlas', 'description' => 'Описание Atlas', 'logo_id' => $media->id]);
        $product = Product::factory()->create(['slug' => 'atlas-beige', 'brand_id' => $brand->id, 'name' => 'Atlas Beige', 'description' => 'Матовая плитка']);
        $product->images()->create([
            'disk' => 'public', 'path' => 'products/atlas.jpg', 'mime_type' => 'image/jpeg', 'size' => 1, 'is_primary' => true,
        ]);
        $category = Category::factory()->create([
            'name' => 'Плитка', 'slug' => 'tile', 'description' => ' Керамическая плитка ', 'image_id' => $media->id,
        ]);
        $publicCover = Storage::disk('public')->url($media->path);
        $productCover = Storage::disk('public')->url('products/atlas.jpg');

        $this->actingAs($this->actor('seo-manager'));
        $base = '/api/v1/admin/seo-metadata/';
        $this->getJson($base.'product')->assertOk()->assertJsonPath('data.0.image_url', $productCover)
            ->assertJsonMissingPath('data.0.defaults');
        $detail = $base.'product/'.$product->id;
        $this->getJson($detail)->assertOk()->assertJsonPath('data.defaults', [
            'title' => 'Atlas Beige — AgatCeramic', 'description' => 'Матовая плитка', 'og_title' => 'Atlas Beige',
            'og_description' => 'Матовая плитка', 'og_image_url' => $productCover, 'canonical_path' => '/products/atlas-beige', 'robots' => 'index,follow',
        ])->assertJsonPath('data.seo.title', null);
        $this->putJson($detail, [...self::EMPTY_METADATA, 'title' => 'Ручной заголовок'])->assertOk()
            ->assertJsonPath('data.defaults.title', 'Atlas Beige — AgatCeramic')
            ->assertJsonPath('data.seo.title', 'Ручной заголовок');
        $this->getJson($base.'brand/'.$brand->id)->assertOk()->assertJsonPath('data.defaults', [
            'title' => 'Atlas — AgatCeramic', 'description' => 'Описание Atlas', 'og_title' => 'Atlas — AgatCeramic',
            'og_description' => 'Описание Atlas', 'og_image_url' => $publicCover, 'canonical_path' => '/brand/atlas', 'robots' => 'index,follow',
        ]);
        $this->getJson($base.'category/'.$category->id)->assertOk()->assertJsonPath('data.defaults', [
            'title' => 'Плитка — AgatCeramic', 'description' => 'Керамическая плитка', 'og_title' => 'Плитка — AgatCeramic',
            'og_description' => 'Керамическая плитка', 'og_image_url' => $publicCover, 'canonical_path' => '/category/tile', 'robots' => 'index,follow',
        ]);
        $category->update(['description' => null]);
        $this->getJson($base.'category/'.$category->id)->assertOk()
            ->assertJsonPath('data.defaults.description', 'Товары категории «Плитка» в каталоге AgatCeramic.');
    }

    public function test_seo_manager_can_find_and_edit_catalog_entities_without_catalog_access(): void
    {
        $category = Category::factory()->create(['name' => 'Tile', 'slug' => 'tile']);
        $brand = Brand::factory()->create(['name' => 'Brand One', 'slug' => 'brand-one']);
        $product = Product::factory()->create(['category_id' => $category->id, 'brand_id' => $brand->id, 'name' => 'Sample', 'slug' => 'sample']);
        $image = $this->media('cover');
        $imageUrl = Storage::disk('public')->url($image->path);
        $this->actingAs($this->actor('seo-manager'));

        $this->getJson('/api/v1/admin/products')->assertForbidden();
        foreach (['product' => $product, 'category' => $category, 'brand' => $brand] as $type => $entity) {
            $list = '/api/v1/admin/seo-metadata/'.$type;
            $detail = $list.'/'.$entity->id;
            $this->getJson($list.'?search='.strtoupper($entity->slug).'&per_page=1')->assertOk()
                ->assertJsonPath('data.0.slug', $entity->slug)->assertJsonPath('meta.total', 1);
            $this->getJson($list.'?search=%25')->assertOk()->assertJsonCount(0, 'data');
            $this->getJson($detail)->assertOk()->assertJsonFragment([...self::EMPTY_METADATA, 'og_image_url' => null]);
            $metadata = [
                'title' => strtoupper($type), 'description' => 'Описание '.$type,
                'og_title' => 'OG '.$type, 'og_description' => 'OG описание '.$type, 'og_image_media_id' => $image->id,
            ];
            $this->putJson($detail, $metadata)->assertOk()->assertJsonPath('data.seo.og_image_url', $imageUrl);
            $this->putJson($detail, $metadata)->assertOk();
            $this->getJson($detail)->assertOk()->assertJsonFragment([...$metadata, 'og_image_url' => $imageUrl]);
            $this->assertDatabaseHas('audit_logs', ['action' => 'seo-metadata.updated', 'entity_type' => $entity::class, 'entity_id' => $entity->id]);
        }
        $this->assertDatabaseCount('seo_metadata', 3);
        $this->assertDatabaseCount('audit_logs', 3);
        $this->assertSame('Sample', $product->refresh()->name);

        $this->getJson('/api/v1/products/sample')->assertOk()->assertJsonPath('data.seo.title', 'PRODUCT')
            ->assertJsonPath('data.seo.og_image_url', $imageUrl)->assertJsonMissingPath('data.seo.og_image_media_id');
        $this->getJson('/api/v1/brands/brand-one')->assertOk()->assertJsonPath('data.seo.description', 'Описание brand');
        $this->getJson('/api/v1/brands')->assertOk()->assertJsonMissingPath('data.0.seo');
        $this->getJson('/api/v1/catalog?category=tile')->assertOk()->assertJsonPath('meta.active_category.slug', 'tile')
            ->assertJsonPath('meta.active_category.seo.og_title', 'OG category')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/catalog')->assertOk()->assertJsonPath('meta.active_category', null);
        $category->update(['is_active' => false]);
        $this->getJson('/api/v1/catalog?category=tile')->assertOk()->assertJsonPath('meta.active_category', null);
        $this->getJson('/api/v1/products/sample')->assertNotFound();
    }

    public function test_permissions_and_validation_prevent_invalid_metadata(): void
    {
        $brand = Brand::factory()->create();
        $list = '/api/v1/admin/seo-metadata/brand';
        $detail = $list.'/'.$brand->id;
        $this->getJson($list)->assertUnauthorized();
        $this->actingAs($this->actor('catalog-manager'))->getJson($list)->assertForbidden();
        $this->getJson($detail)->assertForbidden();
        $this->putJson($detail, self::EMPTY_METADATA)->assertForbidden();
        $this->actingAs($this->actor('seo-manager'))->getJson($list.'?per_page=101')->assertUnprocessable();
        $this->getJson('/api/v1/admin/seo-metadata/collection')->assertNotFound();
        $this->getJson($list.'/999')->assertNotFound();
        $this->putJson($detail, ['title' => 'Only title'])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['description']]]);
        $this->putJson($detail, [...self::EMPTY_METADATA, 'title' => str_repeat('a', 256)])->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['title']]]);
        foreach ([$this->media('private', 'local'), $this->media('document', kind: 'document'), $this->media('invalid-mime', mime: 'text/html')] as $media) {
            $this->putJson($detail, [...self::EMPTY_METADATA, 'og_image_media_id' => $media->id])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['og_image_media_id']]]);
        }
        $this->assertDatabaseCount('seo_metadata', 0);
    }

    public function test_canonical_paths_are_published_and_reset_without_losing_legacy_write_compatibility(): void
    {
        $category = Category::factory()->create(['slug' => 'tile']);
        $brand = Brand::factory()->create(['slug' => 'atlas']);
        $product = Product::factory()->create(['slug' => 'sample', 'category_id' => $category->id, 'brand_id' => $brand->id]);
        $this->actingAs($this->actor('seo-manager'));

        foreach ([
            ['product', $product->id, '/products/sample', '/api/v1/products/sample', 'data.seo'],
            ['brand', $brand->id, '/brand/atlas', '/api/v1/brands/atlas', 'data.seo'],
            ['category', $category->id, '/category/tile', '/api/v1/catalog?category=tile', 'meta.active_category.seo'],
        ] as [$type, $id, $automatic, $publicUrl, $jsonPath]) {
            $detail = '/api/v1/admin/seo-metadata/'.$type.'/'.$id;
            $this->getJson($detail)->assertOk()->assertJsonPath('data.defaults.canonical_path', $automatic)
                ->assertJsonPath('data.seo.canonical_path', null);
            $this->putJson($detail, [...self::EMPTY_METADATA, 'canonical_path' => '/collection/atlas/stone'])
                ->assertOk()->assertJsonPath('data.seo.canonical_path', '/collection/atlas/stone');
            $this->assertSame(['canonical_path'], AuditLog::query()->latest('id')->firstOrFail()->metadata['fields']);
            $this->putJson($detail, self::EMPTY_METADATA)->assertOk()
                ->assertJsonPath('data.seo.canonical_path', '/collection/atlas/stone');
            $this->getJson($publicUrl)->assertOk()->assertJsonPath($jsonPath.'.canonical_path', '/collection/atlas/stone');
        }

        $this->getJson('/api/v1/catalog')->assertOk()->assertJsonPath('data.0.canonical_path', '/collection/atlas/stone');
        $this->getJson('/api/v1/brands')->assertOk()->assertJsonPath('data.0.canonical_path', '/collection/atlas/stone');

        $this->putJson('/api/v1/admin/seo-metadata/product/'.$product->id, [...self::EMPTY_METADATA, 'canonical_path' => null])
            ->assertOk()->assertJsonPath('data.seo.canonical_path', null);
        $this->assertDatabaseMissing('seo_metadata', ['product_id' => $product->id]);
        $this->getJson('/api/v1/products/sample')->assertOk()->assertJsonPath('data.seo.canonical_path', null);
    }

    public function test_canonical_path_rejects_external_urls_and_ambiguous_or_private_paths(): void
    {
        $brand = Brand::factory()->create();
        $this->actingAs($this->actor('seo-manager'));
        $detail = '/api/v1/admin/seo-metadata/brand/'.$brand->id;

        foreach (['https://external.example/atlas', '//external.example', '/\\external.example', '/products/../atlas',
            '/%2fatlas', '/catalog?brand=atlas', '/catalog#products', '/brand//atlas', '/brand/atlas/', '/preview/atlas',
            '/checkout', '/cart', '/home', "/brand/at\nlas", '/'.str_repeat('a', 1024),
        ] as $path) {
            $this->putJson($detail, [...self::EMPTY_METADATA, 'canonical_path' => $path])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['canonical_path']]]);
        }
        $this->assertDatabaseCount('seo_metadata', 0);
        $this->putJson($detail, [...self::EMPTY_METADATA, 'canonical_path' => '/'])
            ->assertOk()->assertJsonPath('data.seo.canonical_path', '/');
    }

    public function test_robots_overrides_are_published_and_can_be_reset_independently(): void
    {
        $category = Category::factory()->create(['slug' => 'tile']);
        $brand = Brand::factory()->create(['slug' => 'atlas']);
        $product = Product::factory()->create(['slug' => 'sample', 'category_id' => $category->id, 'brand_id' => $brand->id]);
        $this->actingAs($this->actor('seo-manager'));

        foreach ([
            ['product', $product->id, '/products/sample', '/catalog', 'noindex,follow'],
            ['category', $category->id, '/categories/tile', '/categories', 'noindex,nofollow'],
            ['brand', $brand->id, '/brands/atlas', '/brands', 'index,nofollow'],
        ] as [$type, $id, $profile, $listing, $robots]) {
            $detail = '/api/v1/admin/seo-metadata/'.$type.'/'.$id;
            $this->getJson($detail)->assertOk()->assertJsonPath('data.defaults.robots', 'index,follow')
                ->assertJsonPath('data.seo.robots', null);
            $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => $robots])
                ->assertOk()->assertJsonPath('data.seo.robots', $robots);
            $this->assertSame(['robots'], AuditLog::query()->latest('id')->firstOrFail()->metadata['fields']);
            $this->putJson($detail, self::EMPTY_METADATA)->assertOk()->assertJsonPath('data.seo.robots', $robots);
            $this->getJson('/api/v1'.$profile)->assertOk()->assertJsonPath('data.seo.robots', $robots);
            $this->getJson('/api/v1'.$listing)->assertOk()->assertJsonPath('data.0.robots', $robots);
        }
        $this->getJson('/api/v1/catalog?category=tile')->assertOk()
            ->assertJsonPath('meta.active_category.seo.robots', 'noindex,nofollow');

        $detail = '/api/v1/admin/seo-metadata/product/'.$product->id;
        $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => 'index,follow'])
            ->assertOk()->assertJsonPath('data.seo.robots', 'index,follow');
        $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => null, 'canonical_path' => '/products/other'])
            ->assertOk()->assertJsonPath('data.seo.robots', null)->assertJsonPath('data.seo.canonical_path', '/products/other');
        $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => 'noindex,follow', 'canonical_path' => null])
            ->assertOk()->assertJsonPath('data.seo.robots', 'noindex,follow')->assertJsonPath('data.seo.canonical_path', null);
        $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => null])->assertOk()->assertJsonPath('data.seo.robots', null);
        $this->assertDatabaseMissing('seo_metadata', ['product_id' => $product->id]);
    }

    public function test_robots_rejects_unknown_directives_and_non_strings(): void
    {
        $brand = Brand::factory()->create();
        $detail = '/api/v1/admin/seo-metadata/brand/'.$brand->id;
        $this->actingAs($this->actor('seo-manager'));

        foreach (['noindex', 'all', 'index,follow,noarchive', "index,follow\r\nUser-Agent: *", ['noindex', 'follow'], true] as $value) {
            $this->putJson($detail, [...self::EMPTY_METADATA, 'robots' => $value])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['robots']]]);
        }
        $this->assertDatabaseCount('seo_metadata', 0);
    }

    public function test_only_public_images_are_listed_for_an_actor_with_seo_permission_alone(): void
    {
        $actor = $this->actor('seo-manager');
        $role = $actor->roles()->sole();
        $role->permissions()->sync([Permission::query()->where('code', 'seo.manage')->sole()->id]);
        $image = $this->media('public');
        $this->media('private', 'local');
        $this->media('document', kind: 'document');
        $this->media('invalid-mime', mime: 'text/html');

        $this->actingAs($actor)->getJson('/api/v1/admin/media')->assertForbidden();
        $this->getJson('/api/v1/admin/seo-metadata/images?search=PUBLIC')->assertOk()
            ->assertJsonPath('data.0.id', $image->id)->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/admin/seo-metadata/images')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_clearing_and_catalog_deletion_release_media_references(): void
    {
        $image = $this->media('shared');
        $brand = Brand::factory()->create();
        $category = Category::factory()->create();
        $brandUrl = '/api/v1/admin/seo-metadata/brand/'.$brand->id;
        $mediaUrl = '/api/v1/admin/media/'.$image->id;
        $metadata = [...self::EMPTY_METADATA, 'og_image_media_id' => $image->id];
        $this->actingAs($this->actor('seo-manager'))->putJson($brandUrl, $metadata)->assertOk();
        $this->assertSame(['og_image_media_id'], AuditLog::query()->sole()->metadata['fields']);
        $this->putJson('/api/v1/admin/seo-metadata/category/'.$category->id, $metadata)->assertOk();
        $this->deleteJson($mediaUrl)->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['media']]]);
        $this->putJson($brandUrl, self::EMPTY_METADATA)->assertOk()->assertJsonPath('data.seo.og_image_url', null);
        $this->assertDatabaseCount('seo_metadata', 1);
        $this->getJson('/api/v1/brands/'.$brand->slug)->assertOk()->assertJsonPath('data.seo.og_image_url', null);
        $category->delete();
        $this->assertDatabaseCount('seo_metadata', 0);
        $this->deleteJson($mediaUrl)->assertNoContent();
    }

    private function actor(string $slug): User
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $actor = User::factory()->create();
        $actor->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $actor;
    }

    private function media(string $key, string $disk = 'public', string $kind = 'image', string $mime = 'image/webp'): Media
    {
        return Media::query()->create([
            'kind' => $kind, 'disk' => $disk, 'path' => 'media/'.$key.'.webp',
            'mime_type' => $mime, 'size' => 1, 'title' => $key,
        ]);
    }
}
