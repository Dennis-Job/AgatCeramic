<?php

namespace Tests\Feature\Api;

use App\Models\AuditLog;
use App\Models\Banner;
use App\Models\HomePage;
use App\Models\Media;
use App\Models\Page;
use App\Models\Role;
use App\Models\Slider;
use App\Models\User;
use App\Services\HomePageManagementService;
use App\Services\MediaManagementService;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HomePageManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_migration_preserves_the_existing_homepage_and_exposes_published_hero_slides(): void
    {
        $this->getJson('/api/v1/home-page')->assertOk()
            ->assertJsonPath('data.categories.items.0.id', 'porcelain')
            ->assertJsonPath('data.hero_slides.0.image_url', '/images/home/hero-porcelain.webp')
            ->assertJsonCount(3, 'data.hero_slides');

        $page = HomePage::query()->findOrFail(1);
        $slider = Slider::query()->findOrFail($page->hero_slider_id);
        $slider->banners()->firstOrFail()->update(['is_published' => false]);
        $this->getJson('/api/v1/home-page')->assertJsonCount(2, 'data.hero_slides');
        $slider->update(['is_published' => false]);
        $this->getJson('/api/v1/home-page')->assertJsonCount(0, 'data.hero_slides');
    }

    public function test_content_manager_can_update_sections_and_public_media_projection(): void
    {
        $manager = $this->userWithRole('content-manager');
        $media = Media::query()->create([
            'kind' => 'image', 'disk' => 'public', 'path' => 'media/about.webp',
            'mime_type' => 'image/webp', 'size' => 12, 'title' => 'О проекте',
        ]);
        $payload = $this->getJson('/api/v1/home-page')->json('data.about');
        $payload['title'] = 'Новая история';
        $payload['image_media_id'] = $media->id;
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['about' => $payload])
            ->assertOk()->assertJsonPath('data.about.title', 'Новая история')
            ->assertJsonPath('data.about.image_url', '/images/home/materials.webp');
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.about.title', 'Философия материала');
        $this->actingAs($manager)->postJson('/api/v1/admin/home-page/publish')->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.about.image_url', Storage::disk('public')->url('media/about.webp'));
        $header = $this->actingAs($manager)->getJson('/api/v1/admin/home-page')->json('data.header');
        unset($header['logo_url']);
        $header['logo_media_id'] = $media->id;
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['header' => $header])->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.header.logo_url', null);
        $this->actingAs($manager)->postJson('/api/v1/admin/home-page/publish')->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.header.logo_url', null);
        $this->actingAs($manager)->postJson('/api/v1/admin/site-appearance/publish')->assertOk()->assertJsonPath('data.has_unpublished_changes', false);
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.header.logo_url', Storage::disk('public')->url('media/about.webp'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'home-page.updated', 'entity_id' => 1]);

        try {
            app(MediaManagementService::class)->delete($manager, $media);
            self::fail('Referenced home page media must not be deleted.');
        } catch (ValidationException $exception) {
            self::assertArrayHasKey('media', $exception->errors());
        }
    }

    public function test_update_rejects_unsafe_urls_and_duplicate_category_ids(): void
    {
        $manager = $this->userWithRole('content-manager');
        $promo = $this->getJson('/api/v1/home-page')->json('data.promo');
        $promo['link_url'] = '//evil.example';
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['promo' => $promo])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['promo.link_url']]]);

        $categories = $this->getJson('/api/v1/home-page')->json('data.categories');
        $categories['items'][1]['id'] = $categories['items'][0]['id'];
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['categories' => $categories])
            ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => ['categories.items.0.id']]]);
    }

    public function test_home_page_management_requires_content_permission(): void
    {
        $this->getJson('/api/v1/admin/home-page')->assertUnauthorized();
        $this->actingAs($this->userWithRole('analyst'))->getJson('/api/v1/admin/home-page')->assertForbidden();
        $this->actingAs($this->userWithRole('analyst'))->patchJson('/api/v1/admin/home-page', ['hero_slider_id' => null])->assertForbidden();
        $this->actingAs($this->userWithRole('super-admin'))->getJson('/api/v1/admin/home-page')->assertOk();
    }

    public function test_selected_slider_must_exist_and_unpublished_banner_is_hidden(): void
    {
        $manager = $this->userWithRole('content-manager');
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['hero_slider_id' => 999999])->assertUnprocessable();
        $banner = Banner::query()->create(['eyebrow' => 'Новый', 'title' => 'Слайд', 'is_published' => false]);
        $slider = Slider::query()->create(['name' => 'Тест', 'slug' => 'test-home', 'is_published' => true]);
        $slider->banners()->attach($banner->id, ['position' => 1]);
        $this->actingAs($manager)->patchJson('/api/v1/admin/home-page', ['hero_slider_id' => $slider->id])
            ->assertOk()->assertJsonCount(0, 'data.hero_slides');
        $banner->update(['is_published' => true]);
        $this->actingAs($manager)->postJson('/api/v1/admin/home-page/publish')->assertOk();
        $this->getJson('/api/v1/home-page')->assertJsonPath('data.hero_slides.0.title', 'Слайд');
    }

    public function test_banner_editor_accepts_safe_local_homepage_assets(): void
    {
        $this->actingAs($this->userWithRole('content-manager'))->postJson('/api/v1/admin/banners', [
            'eyebrow' => 'AgatCeramic · Новинка',
            'title' => 'Новый слайд',
            'image_url' => '/images/home/hero-porcelain.webp',
            'image_alt' => 'Керамогранит в интерьере',
            'link_label' => 'Каталог',
            'link_url' => '/#catalog',
        ])->assertCreated()->assertJsonPath('data.image_alt', 'Керамогранит в интерьере')
            ->assertJsonPath('data.link_url', '/#catalog');
    }

    public function test_existing_http_banner_urls_can_be_retained_but_not_added(): void
    {
        $manager = $this->userWithRole('content-manager');
        $banner = Banner::query()->create([
            'title' => 'Старый баннер', 'image_url' => 'http://legacy.example/image.jpg',
            'link_label' => 'Перейти', 'link_url' => 'http://legacy.example/catalog',
        ]);
        $this->actingAs($manager)->patchJson('/api/v1/admin/banners/'.$banner->id, [
            'title' => 'Обновлённый баннер',
            'image_url' => 'http://legacy.example/image.jpg',
            'link_url' => 'http://legacy.example/catalog',
        ])->assertOk();
        $this->actingAs($manager)->patchJson('/api/v1/admin/banners/'.$banner->id, [
            'link_url' => 'http://other.example/catalog',
        ])->assertUnprocessable();
    }

    /** @return array<string, array{string}> */
    public static function layoutWritePaths(): array
    {
        return [
            'legacy home editor' => ['/api/v1/admin/home-page'],
            'appearance editor' => ['/api/v1/admin/site-appearance'],
        ];
    }

    #[DataProvider('layoutWritePaths')]
    public function test_layout_updates_preserve_omitted_fields_and_allow_explicit_clearing(string $path): void
    {
        $this->actingAs($this->userWithRole('content-manager'));
        $home = HomePage::query()->findOrFail(1);
        $draft = Page::query()->where('slug', 'home')->sole();
        $published = $draft->published_snapshot;
        $header = $home->content['header'];
        $header['menu_note'] = 'Помощь с выбором';
        $footer = $home->content['footer'];
        $footer['navigation_links'] = [['label' => 'Доставка', 'to' => '/delivery']];
        $footer['social_links'] = [['label' => 'Сообщество', 'to' => 'https://example.com/community']];
        $footer['bottom_right_url'] = '/privacy';
        $this->patchJson($path, ['header' => $header, 'footer' => $footer])->assertOk();

        unset($header['menu_note'], $footer['navigation_links'], $footer['social_links'], $footer['bottom_right_url']);
        $header['topbar_left'] = 'Старый редактор';
        $footer['bottom_left'] = 'Неизменяемый copyright';
        $this->patchJson($path, ['header' => $header, 'footer' => $footer])->assertOk();
        $stored = $home->refresh()->content;
        self::assertSame('Помощь с выбором', $stored['header']['menu_note']);
        self::assertSame([['label' => 'Доставка', 'to' => '/delivery']], $stored['footer']['navigation_links']);
        self::assertSame([['label' => 'Сообщество', 'to' => 'https://example.com/community']], $stored['footer']['social_links']);
        self::assertSame('/privacy', $stored['footer']['bottom_right_url']);
        self::assertSame($published['site_layout']['footer']['bottom_left'], $stored['footer']['bottom_left']);
        self::assertSame($stored['header'], $draft->refresh()->site_layout['header']);
        self::assertSame($stored['footer'], $draft->site_layout['footer']);

        $header['menu_note'] = null;
        $footer['navigation_links'] = [];
        $footer['social_links'] = [];
        $footer['explore_links'] = [];
        $footer['bottom_right_url'] = null;
        $this->patchJson($path, ['header' => $header, 'footer' => $footer])->assertOk();
        $stored = $home->refresh()->content;
        self::assertSame('', $stored['header']['menu_note']);
        self::assertSame([], $stored['footer']['navigation_links']);
        self::assertSame([], $stored['footer']['social_links']);
        self::assertSame([], $stored['footer']['explore_links']);
        self::assertSame('', $stored['footer']['bottom_right_url']);
        self::assertSame($stored['header'], $draft->refresh()->site_layout['header']);
        self::assertSame($stored['footer'], $draft->site_layout['footer']);
        self::assertSame($published, $draft->published_snapshot);
    }

    public function test_partial_content_update_synchronizes_only_supplied_blocks_slider_and_seo(): void
    {
        $this->actingAs($this->userWithRole('content-manager'));
        $home = HomePage::query()->findOrFail(1);
        $draft = Page::query()->where('slug', 'home')->sole();
        $blocks = array_reverse($draft->blocks);
        $blocks[0]['enabled'] = false;
        $draft->update(['blocks' => $blocks]);
        $before = $draft->only(['site_layout', 'published_snapshot', 'published_at', 'is_published']);
        $content = $home->content;
        $about = [...$content['about'], 'title' => 'Новый черновик'];
        $seo = [...$content['seo'], 'title' => 'Новое SEO'];
        $payload = ['hero_slider_id' => null, 'about' => $about, 'seo' => $seo];

        $this->patchJson('/api/v1/admin/home-page', $payload)->assertOk();
        $home->refresh();
        self::assertNull($home->hero_slider_id);
        self::assertSame(array_replace($content, ['about' => $about, 'seo' => $seo]), $home->content);
        foreach ($blocks as &$block) {
            if ($block['type'] === 'hero') {
                $block['data'] = ['slider_id' => null];
            } elseif ($block['type'] === 'about') {
                $block['data'] = $about;
            }
        }
        unset($block);
        self::assertSame($blocks, $draft->refresh()->blocks);
        self::assertSame($seo, $draft->seo);
        self::assertEquals($before, $draft->only(array_keys($before)));
        $audit = AuditLog::query()->where('action', 'home-page.updated')->sole();
        self::assertSame(array_keys($payload), array_values($audit->metadata['fields']));
        self::assertEqualsCanonicalizing(['hero_slider_id', 'content'], array_values($audit->metadata['columns']));

        $this->patchJson('/api/v1/admin/home-page', ['marquee' => $content['marquee']])->assertOk();
        self::assertNull($home->refresh()->hero_slider_id);
        self::assertSame($seo, $draft->refresh()->seo);
        self::assertSame($blocks, $draft->blocks);
        self::assertEquals($before, $draft->only(array_keys($before)));
    }

    /** @return array<string, array{bool, string}> */
    public static function unavailableMedia(): array
    {
        return [
            'removed before legacy media check' => [false, 'image_media_id'],
            'private before draft media synchronization' => [true, 'blocks'],
        ];
    }

    #[DataProvider('unavailableMedia')]
    public function test_unavailable_media_rolls_back_both_home_records_and_allows_retry(bool $private, string $error): void
    {
        $actor = $this->userWithRole('content-manager');
        $home = HomePage::query()->findOrFail(1);
        $draft = Page::query()->where('slug', 'home')->sole();
        $homeBefore = $home->getAttributes();
        $draftBefore = $draft->getAttributes();
        $mediaBefore = DB::table('page_media')->where('page_id', $draft->id)->orderBy('media_id')->get()->all();
        $media = Media::query()->create([
            'kind' => 'image', 'disk' => 'public', 'path' => 'media/draft.webp',
            'mime_type' => 'image/webp', 'size' => 12, 'title' => 'Черновик',
        ]);
        $content = $home->content;
        $attributes = [
            'about' => [...$content['about'], 'title' => 'Откатить', 'image_media_id' => $media->id],
            'seo' => [...$content['seo'], 'title' => 'Откатить SEO'],
            'hero_slider_id' => null,
            'filters' => ['visible_options_limit' => 6],
        ];
        // Simulate media becoming unavailable after the request has been validated.
        if ($private) {
            $media->update(['disk' => 'private']);
        } else {
            $media->delete();
        }
        $service = app(HomePageManagementService::class);
        try {
            $service->update($actor, $attributes);
            self::fail('Unavailable media must reject the entire update.');
        } catch (ValidationException $exception) {
            self::assertArrayHasKey($error, $exception->errors());
        }

        self::assertSame($homeBefore, $home->refresh()->getAttributes());
        self::assertSame($draftBefore, $draft->refresh()->getAttributes());
        self::assertEquals($mediaBefore, DB::table('page_media')->where('page_id', $draft->id)->orderBy('media_id')->get()->all());
        $this->assertDatabaseMissing('audit_logs', ['action' => 'home-page.updated']);

        $attributes['about']['image_media_id'] = null;
        $service->update($actor, $attributes);
        self::assertSame('Откатить', $home->refresh()->content['about']['title']);
        self::assertSame('Откатить SEO', $draft->refresh()->seo['title']);
        self::assertSame(6, $draft->site_layout['filters']['visible_options_limit']);
        self::assertSame($draftBefore['published_snapshot'], $draft->getRawOriginal('published_snapshot'));
        $this->assertDatabaseHas('audit_logs', ['action' => 'home-page.updated', 'entity_id' => 1]);
    }

    private function userWithRole(string $slug): User
    {
        $this->seed(RoleSeeder::class);
        $this->seed(PermissionSeeder::class);
        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->where('slug', $slug)->sole());

        return $user;
    }
}
