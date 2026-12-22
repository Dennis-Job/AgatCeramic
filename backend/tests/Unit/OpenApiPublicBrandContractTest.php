<?php

namespace Tests\Unit;

use Tests\TestCase;

class OpenApiPublicBrandContractTest extends TestCase
{
    public function test_public_brand_profile_and_pagination_are_documented_without_admin_metadata(): void
    {
        $spec = json_decode(file_get_contents(base_path('../docs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('#/components/schemas/PublicBrandCollection', $spec['paths']['/brands']['get']['responses']['200']['content']['application/json']['schema']['$ref']);
        self::assertArrayHasKey('422', $spec['paths']['/brands']['get']['responses']);
        self::assertArrayHasKey('404', $spec['paths']['/brands/{slug}']['get']['responses']);
        self::assertSame('#/components/schemas/PublicBrandResponse', $spec['paths']['/brands/{slug}']['get']['responses']['200']['content']['application/json']['schema']['$ref']);
        $schema = $spec['components']['schemas']['PublicBrand'];
        self::assertSame(['id', 'name', 'slug', 'description', 'logo_url', 'logo_alt', 'canonical_path', 'robots'], array_keys($schema['properties']));
        self::assertSame(array_keys($schema['properties']), $schema['required']);
        self::assertSame(['string', 'null'], $schema['properties']['logo_url']['type']);
        self::assertSame('#/components/schemas/CanonicalPathOverride', $schema['properties']['canonical_path']['$ref']);
        self::assertSame('#/components/schemas/SeoRobotsOverride', $schema['properties']['robots']['$ref']);
        self::assertFalse($schema['additionalProperties']);

        $schemas = $spec['components']['schemas'];
        $detail = $schemas['PublicBrandDetail'];
        foreach (['cover_url', 'cover_alt'] as $field) {
            self::assertContains($field, $detail['required']);
            self::assertSame(['string', 'null'], $detail['properties'][$field]['type']);
        }
        self::assertArrayNotHasKey('cover_id', $detail['properties']);
        foreach (['StoreBrandRequest', 'UpdateBrandRequest', 'Brand'] as $name) {
            self::assertSame(['integer', 'null'], $schemas[$name]['properties']['cover_id']['type']);
        }
        foreach (['cover_id', 'cover'] as $field) {
            self::assertContains($field, $schemas['Brand']['required']);
            self::assertArrayNotHasKey($field, $schemas['EmbeddedBrand']['properties']);
        }
        self::assertSame('#/components/schemas/Media', $schemas['Brand']['properties']['cover']['anyOf'][0]['$ref']);
    }
}
