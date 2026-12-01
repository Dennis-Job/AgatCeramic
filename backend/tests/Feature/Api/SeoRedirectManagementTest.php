<?php

namespace Tests\Feature\Api;

use App\Models\Category;
use App\Models\Page;
use App\Models\Role;
use App\Models\User;
use App\Services\SeoRedirectHistory;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class SeoRedirectManagementTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN_URL = '/api/v1/admin/seo/redirects';

    public function test_seo_manager_can_create_update_list_and_delete_redirects(): void
    {
        $this->actAsSeoManager();
        $home = Page::query()->where('slug', 'home')->sole();
        $home->update(['is_published' => true]);
        $rule = ['source_path' => '/legacy/tile.html', 'target_path' => '/catalog'];
        $id = $this->postJson(self::ADMIN_URL, $rule)->assertCreated()
            ->assertJsonPath('data.source_path', $rule['source_path'])->json('data.id');

        $this->getJson(self::ADMIN_URL)->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.target_path', '/catalog');
        $this->resolve($rule['source_path'])->assertOk()->assertJsonPath('data.target_path', '/catalog');

        $this->patchJson(self::ADMIN_URL.'/'.$id, ['source_path' => '/old-catalog', 'target_path' => '/'])
            ->assertOk()->assertJsonPath('data.source_path', '/old-catalog');
        $this->resolve($rule['source_path'])->assertNotFound();
        $this->resolve('/old-catalog')->assertOk()->assertJsonPath('data.target_path', '/');

        $home->update(['is_published' => false]);
        $this->resolve('/old-catalog')->assertNotFound();

        $this->deleteJson(self::ADMIN_URL.'/'.$id)->assertNoContent();
        $this->resolve('/old-catalog')->assertNotFound();
        foreach (['created', 'updated', 'deleted'] as $event) {
            $this->assertDatabaseHas('audit_logs', ['action' => 'seo-redirect.'.$event, 'entity_id' => $id]);
        }
    }

    public function test_only_seo_managers_can_manage_redirects(): void
    {
        $this->getJson(self::ADMIN_URL)->assertUnauthorized();
        $this->actingAs(User::factory()->create());
        $this->getJson(self::ADMIN_URL)->assertForbidden();
        $this->postJson(self::ADMIN_URL, ['source_path' => '/legacy', 'target_path' => '/'])->assertForbidden();
    }

    public function test_rules_require_safe_distinct_paths_and_a_live_destination(): void
    {
        $category = Category::factory()->create(['slug' => 'tile']);
        $this->actAsSeoManager();
        foreach ([
            ['/preview/secret', '/', 'source_path'],
            ['/category/tile', '/', 'source_path'],
            ['//external.example/path', '/', 'source_path'],
            ['/a/../b', '/', 'source_path'],
            ['/a?query=1', '/', 'source_path'],
            ['/a', '/a', 'target_path'],
            ['/a', 'https://external.example/path', 'target_path'],
            ['/a', '/missing-page', 'target_path'],
        ] as [$source, $target, $field]) {
            $this->postJson(self::ADMIN_URL, ['source_path' => $source, 'target_path' => $target])
                ->assertUnprocessable()->assertJsonStructure(['error' => ['details' => [$field]]]);
        }

        $this->postJson(self::ADMIN_URL, ['source_path' => '/a', 'target_path' => '/category/tile'])->assertCreated();
        $this->postJson(self::ADMIN_URL, ['source_path' => '/a', 'target_path' => '/catalog'])->assertUnprocessable();
        $this->postJson(self::ADMIN_URL, ['source_path' => '/b', 'target_path' => '/a'])->assertUnprocessable();
        $this->resolve('/a')->assertOk()->assertJsonPath('data.target_path', '/category/tile');

        $category->update(['is_active' => false]);
        $this->resolve('/a')->assertNotFound();
        $category->update(['is_active' => true]);
        Category::factory()->create(['slug' => 'old', 'is_active' => false]);
        $this->postJson(self::ADMIN_URL, ['source_path' => '/category/old', 'target_path' => '/category/tile'])->assertCreated();
        Category::query()->where('slug', 'old')->update(['is_active' => true]);
        $this->resolve('/category/old')->assertNotFound();
    }

    public function test_fixed_cms_routes_are_targets_only_while_published_and_never_sources(): void
    {
        $this->actAsSeoManager();
        $about = Page::query()->where('slug', 'about')->sole();
        $about->update(['is_published' => false]);
        $rule = ['source_path' => '/old-about', 'target_path' => '/about'];
        $this->postJson(self::ADMIN_URL, $rule)->assertUnprocessable()
            ->assertJsonStructure(['error' => ['details' => ['target_path']]]);
        $this->postJson(self::ADMIN_URL, ['source_path' => '/about', 'target_path' => '/'])->assertUnprocessable()
            ->assertJsonStructure(['error' => ['details' => ['source_path']]]);

        $about->update(['is_published' => true]);
        $this->postJson(self::ADMIN_URL, $rule)->assertCreated();
        $this->resolve('/old-about')->assertOk()->assertJsonPath('data.target_path', '/about');

        $about->update(['is_published' => false]);
        $this->resolve('/old-about')->assertNotFound();
    }

    public function test_unavailable_manual_destination_does_not_redirect_to_an_old_owner_of_that_path(): void
    {
        $this->actAsSeoManager();
        $first = Category::factory()->create(['slug' => 'previous-owner']);
        app(SeoRedirectHistory::class)->record('/category/shared', $first);
        $second = Category::factory()->create(['slug' => 'shared']);
        $this->postJson(self::ADMIN_URL, ['source_path' => '/archive', 'target_path' => '/category/shared'])->assertCreated();
        $this->resolve('/archive')->assertOk()->assertJsonPath('data.target_path', '/category/shared');

        $second->update(['is_active' => false]);
        $this->resolve('/archive')->assertNotFound();
        $this->resolve('/category/shared')->assertOk()->assertJsonPath('data.target_path', '/category/previous-owner');
    }

    private function actAsSeoManager(): void
    {
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
        $role = Role::query()->where('slug', 'seo-manager')->sole();
        $actor = User::factory()->create();
        $actor->roles()->attach($role);
        $this->actingAs($actor);
    }

    private function resolve(string $path): TestResponse
    {
        return $this->getJson('/api/v1/seo/redirect?'.http_build_query(['path' => $path]));
    }
}
