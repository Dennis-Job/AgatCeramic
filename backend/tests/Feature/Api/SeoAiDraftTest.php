<?php

namespace Tests\Feature\Api;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SeoAiDraftTest extends TestCase
{
    use RefreshDatabase;

    private const SERVER = 'http://local-model.test:11434/v1/chat/completions';

    private const VARIANTS = [
        ['title' => 'Atlas Sand — плитка AgatCeramic', 'description' => 'Atlas Sand в каталоге AgatCeramic.'],
        ['title' => 'Плитка Atlas Sand', 'description' => 'Посмотрите Atlas Sand в каталоге плитки AgatCeramic.'],
    ];

    #[\Override]
    protected function setUp(): void
    {
        parent::setUp();

        config()->set([
            'seo_ai.enabled' => true,
            'seo_ai.base_url' => 'http://local-model.test:11434/v1/',
            'seo_ai.model' => 'local-model',
            'seo_ai.api_key' => null,
        ]);
        Http::preventStrayRequests();
        $this->seed([RoleSeeder::class, PermissionSeeder::class]);
    }

    public function test_previews_catalog_variants_without_mutating_saved_or_public_seo(): void
    {
        $brand = Brand::factory()->create(['name' => 'Atlas', 'slug' => 'atlas']);
        $parent = Category::factory()->create(['name' => 'Облицовка']);
        $category = Category::factory()->create(['name' => 'Плитка', 'slug' => 'tile', 'parent_id' => $parent->id]);
        $product = Product::factory()->create([
            'name' => 'Atlas Sand', 'slug' => 'atlas-sand', 'category_id' => $category->id, 'brand_id' => $brand->id,
            'sku' => 'private-sku', 'description' => 'Внутренний текст карточки',
        ]);
        $this->signIn('seo-manager');
        Http::fake([self::SERVER => Http::response($this->completion([...self::VARIANTS, self::VARIANTS[0]]))]);
        $base = '/api/v1/admin/seo-metadata/';
        $productPath = $base.'product/'.$product->id;
        $metadata = [
            'title' => 'Сохранённый заголовок', 'description' => 'Сохранённое описание', 'og_title' => 'OG',
            'og_description' => null, 'og_image_media_id' => null, 'robots' => 'index,nofollow',
        ];
        $this->getJson($base.'ai-drafts')->assertOk()->assertExactJson(['data' => ['available' => true]]);
        $this->putJson($productPath, $metadata)->assertOk()->assertJsonMissingPath('data.ai_drafts_available');

        foreach ([$productPath, $base.'category/'.$category->id, $base.'brand/'.$brand->id] as $path) {
            $this->postJson($path.'/ai-drafts', ['unexpected' => 'текст из запроса'])
                ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
                ->assertExactJson(['data' => ['variants' => self::VARIANTS]]);
        }

        $outgoingFacts = Http::recorded()->map(static function (array $exchange): mixed {
            /** @var Request $request */
            [$request] = $exchange;
            $content = $request['messages'][1]['content'];

            return json_decode($content, true, flags: JSON_THROW_ON_ERROR);
        })->all();
        $this->assertSame([
            ['type' => 'product', 'name' => 'Atlas Sand', 'category' => 'Плитка', 'brand' => 'Atlas'],
            ['type' => 'category', 'name' => 'Плитка', 'parent_category' => 'Облицовка'],
            ['type' => 'brand', 'name' => 'Atlas'],
        ], $outgoingFacts);
        Http::assertSent(static fn (Request $request): bool => $request->method() === 'POST'
            && $request->url() === self::SERVER && $request['model'] === 'local-model'
            && $request['response_format'] === ['type' => 'json_object']);
        $this->assertDatabaseCount('seo_metadata', 1);
        $this->assertDatabaseCount('audit_logs', 1);
        $this->getJson('/api/v1/products/atlas-sand')->assertOk()->assertJsonPath('data.seo.title', $metadata['title'])
            ->assertJsonPath('data.seo.description', $metadata['description'])
            ->assertJsonPath('data.seo.og_title', $metadata['og_title'])
            ->assertJsonPath('data.seo.robots', $metadata['robots']);
    }

    public function test_generation_requires_seo_permission_and_an_existing_catalog_entity(): void
    {
        $brand = Brand::factory()->create();
        $path = '/api/v1/admin/seo-metadata/brand/'.$brand->id.'/ai-drafts';
        Http::fake([]);

        $this->postJson($path)->assertUnauthorized();
        $this->getJson('/api/v1/admin/seo-metadata/ai-drafts')->assertUnauthorized();
        $this->signIn('catalog-manager');
        $this->postJson($path)->assertForbidden();
        $this->getJson('/api/v1/admin/seo-metadata/ai-drafts')->assertForbidden();
        $this->signIn('seo-manager');
        $this->postJson('/api/v1/admin/seo-metadata/brand/999999/ai-drafts')->assertNotFound();
        $this->postJson('/api/v1/admin/seo-metadata/collection/'.$brand->id.'/ai-drafts')->assertNotFound();
        Http::assertNothingSent();
    }

    public function test_admin_metadata_remains_available_when_generation_is_unconfigured(): void
    {
        $brand = Brand::factory()->create();
        $this->signIn('seo-manager');
        Http::fake([]);
        $path = '/api/v1/admin/seo-metadata/brand/'.$brand->id;

        foreach ([
            ['seo_ai.enabled' => false],
            ['seo_ai.enabled' => true, 'seo_ai.base_url' => ''],
            ['seo_ai.base_url' => 'http://local-model.test:11434/v1/?secret=token'],
        ] as $settings) {
            config()->set($settings);
            $this->getJson($path)->assertOk()->assertJsonMissingPath('data.ai_drafts_available');
            $this->getJson('/api/v1/admin/seo-metadata/ai-drafts')->assertOk()->assertJsonPath('data.available', false);
            $this->postJson($path.'/ai-drafts')->assertServiceUnavailable()
                ->assertJsonPath('error.code', 'seo_ai_unavailable');
        }

        Http::assertNothingSent();
    }

    #[DataProvider('invalidCompletions')]
    public function test_rejects_malformed_provider_results_without_returning_upstream_data(string $content): void
    {
        $brand = Brand::factory()->create();
        $this->signIn('seo-manager');
        Http::fake([self::SERVER => Http::response(['choices' => [['message' => ['content' => $content]]]])]);

        $this->postJson('/api/v1/admin/seo-metadata/brand/'.$brand->id.'/ai-drafts')
            ->assertStatus(502)->assertJsonPath('error.code', 'seo_ai_generation_failed')
            ->assertJsonMissingPath('data');
        $this->assertDatabaseCount('seo_metadata', 0);
    }

    /** @return array<string, array{string}> */
    public static function invalidCompletions(): array
    {
        return [
            'invalid json' => ['provider trace with private details'],
            'empty variants' => ['{"variants":[]}'],
            'blank field' => ['{"variants":[{"title":" ","description":"Description"}]}'],
            'wrong field type' => ['{"variants":[{"title":"Title","description":0}]}'],
            'markup' => ['{"variants":[{"title":"<b>Title</b>","description":"Description"}]}'],
            'oversized title' => ['{"variants":[{"title":"'.str_repeat('а', 256).'","description":"Description"}]}'],
        ];
    }

    public function test_provider_connection_errors_return_a_safe_retryable_error(): void
    {
        $brand = Brand::factory()->create();
        $this->signIn('seo-manager');
        Http::fake([self::SERVER => Http::failedConnection('The internal provider address and diagnostics')]);

        $this->postJson('/api/v1/admin/seo-metadata/brand/'.$brand->id.'/ai-drafts')->assertStatus(502)
            ->assertJsonPath('error.code', 'seo_ai_generation_failed')
            ->assertDontSee('internal provider address');
        Http::assertSentCount(1);
    }

    public function test_generation_rate_limit_does_not_limit_metadata_reads_or_saves(): void
    {
        $brand = Brand::factory()->create();
        $this->signIn('seo-manager');
        Http::fake([self::SERVER => Http::response($this->completion(self::VARIANTS))]);
        $path = '/api/v1/admin/seo-metadata/brand/'.$brand->id;

        foreach (range(1, 5) as $attempt) {
            $this->postJson($path.'/ai-drafts')->assertOk();
        }

        $this->postJson($path.'/ai-drafts')->assertTooManyRequests()->assertHeader('Retry-After');
        Http::assertSentCount(5);
        $this->getJson($path)->assertOk();
        $this->putJson($path, [
            ...self::VARIANTS[0], 'og_title' => null, 'og_description' => null, 'og_image_media_id' => null,
        ])->assertOk()->assertJsonPath('data.seo.title', self::VARIANTS[0]['title']);
    }

    /** @param list<array{title: string, description: string}> $variants
     * @return array{choices: list<array{message: array{content: string}}>}
     */
    private function completion(array $variants): array
    {
        return ['choices' => [['message' => ['content' => json_encode(['variants' => $variants], JSON_THROW_ON_ERROR)]]]];
    }

    private function signIn(string $role): void
    {
        $actor = User::factory()->create();
        $actor->roles()->attach(Role::query()->where('slug', $role)->sole());
        $this->actingAs($actor);
    }
}
