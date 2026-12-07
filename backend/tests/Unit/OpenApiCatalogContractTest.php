<?php

namespace Tests\Unit;

use App\Models\Attribute;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class OpenApiCatalogContractTest extends TestCase
{
    public function test_catalog_seo_is_documented_on_detail_responses_and_active_category_scope(): void
    {
        $spec = json_decode(file_get_contents(base_path('../docs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);
        $schemas = $spec['components']['schemas'];
        $seo = ['$ref' => '#/components/schemas/PublicSeoMetadata'];

        foreach (['PublicProductDetail', 'PublicBrandDetail'] as $schema) {
            self::assertContains('seo', $schemas[$schema]['required']);
            self::assertSame($seo, $schemas[$schema]['properties']['seo']);
        }
        self::assertSame(['id', 'name', 'slug'], $schemas['PublicProductDetail']['properties']['category']['required']);
        self::assertArrayNotHasKey('seo', $schemas['PublicBrand']['properties']);
        $activeCategory = $schemas['PublicCatalogCollection']['properties']['meta']['properties']['active_category'];
        self::assertSame(['object', 'null'], $activeCategory['type']);
        self::assertSame($seo, $activeCategory['properties']['seo']);
    }

    public function test_category_navigation_contract_documents_brand_scope_and_counts(): void
    {
        $spec = json_decode(file_get_contents(base_path('../docs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);
        $schemas = $spec['components']['schemas'];
        self::assertContains('category_navigation', $schemas['PublicCatalogCollection']['required']);
        self::assertSame('#/components/schemas/PublicCatalogNavigation', $schemas['PublicCatalogCollection']['properties']['category_navigation']['$ref']);
        self::assertSame(['brand', 'total', 'categories'], $schemas['PublicCatalogNavigation']['required']);
        self::assertSame('#/components/schemas/PublicCatalogNavigationCategory', $schemas['PublicCatalogNavigation']['properties']['categories']['items']['$ref']);
        self::assertSame(0, $schemas['PublicCatalogNavigationCategory']['properties']['product_count']['minimum']);
        self::assertContains('product_count', $schemas['PublicCatalogNavigationCategory']['required']);
    }

    public function test_brand_navigation_contract_documents_admin_publication_and_public_projection(): void
    {
        $spec = json_decode(file_get_contents(base_path('../docs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);
        $schemas = $spec['components']['schemas'];
        self::assertSame('boolean', $schemas['Brand']['properties']['show_in_catalog_menu']['type'] ?? null);
        self::assertContains('show_in_catalog_menu', $schemas['Brand']['required']);
        self::assertFalse($schemas['StoreBrandRequest']['properties']['show_in_catalog_menu']['default'] ?? null);
        self::assertSame('boolean', $schemas['UpdateBrandRequest']['properties']['show_in_catalog_menu']['type'] ?? null);
        self::assertNotContains('show_in_catalog_menu', $schemas['UpdateBrandRequest']['required'] ?? []);
        self::assertContains('brand_navigation', $schemas['PublicCatalogCollection']['required']);
        self::assertSame('#/components/schemas/PublicCatalogBrand', $schemas['PublicCatalogCollection']['properties']['brand_navigation']['items']['$ref']);
        self::assertSame(['id', 'name', 'slug'], $schemas['PublicCatalogBrand']['required']);
        self::assertSame(['id', 'name', 'slug'], array_keys($schemas['PublicCatalogBrand']['properties']));
    }

    #[Test]
    public function it_documents_every_catalog_management_route_and_resource_schema(): void
    {
        $spec = json_decode(file_get_contents(base_path('../docs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);

        $expectedOperations = [
            '/admin/categories' => ['get', 'post'],
            '/admin/categories/{category}' => ['get', 'put', 'patch', 'delete'],
            '/admin/categories/tree' => ['get'],
            '/admin/categories/{category}/attributes' => ['get', 'put'],
            '/admin/categories/{category}/attribute-groups' => ['get', 'put'],
            '/admin/attribute-groups' => ['get', 'post'],
            '/admin/attribute-groups/{attribute_group}' => ['get', 'put', 'patch', 'delete'],
            '/admin/attributes' => ['get', 'post'],
            '/admin/attributes/{attribute}' => ['get', 'put', 'patch', 'delete'],
            '/admin/brands' => ['get', 'post'],
            '/admin/brands/{brand}' => ['get', 'put', 'patch', 'delete'],
            '/admin/collections' => ['get', 'post'],
            '/admin/collections/{collection}' => ['get', 'put', 'patch', 'delete'],
            '/admin/products' => ['get', 'post'],
            '/admin/products/filter-counts' => ['get'],
            '/admin/products/export' => ['get', 'post'],
            '/admin/products/import' => ['post'],
            '/admin/products/import-template' => ['get'],
            '/admin/product-imports/{productImport}' => ['get'],
            '/admin/product-imports/{productImport}/errors' => ['get'],
            '/admin/products/{product}' => ['get', 'put', 'patch', 'delete'],
            '/admin/product-groups' => ['get', 'post'],
            '/admin/product-groups/lookup' => ['get'],
            '/admin/product-groups/{product_group}' => ['get', 'put', 'patch', 'delete'],
            '/admin/products/{product}/attributes' => ['get', 'put'],
            '/admin/products/{product}/images' => ['get', 'post'],
            '/admin/products/{product}/images/order' => ['put'],
            '/admin/products/{product}/images/{image}' => ['patch', 'delete'],
            '/admin/products/{product}/relations' => ['get', 'put'],
            '/admin/products/{product}/relation-candidates' => ['get'],
        ];

        foreach ($expectedOperations as $path => $methods) {
            self::assertArrayHasKey($path, $spec['paths']);

            foreach ($methods as $method) {
                self::assertArrayHasKey($method, $spec['paths'][$path]);
            }
        }

        foreach (['Category', 'AttributeGroup', 'Attribute', 'AttributeOption', 'Brand', 'CatalogCollection', 'Product', 'ProductGroup', 'ProductAttributeValue', 'ProductImage', 'ProductRelation'] as $schema) {
            self::assertArrayHasKey($schema, $spec['components']['schemas']);
            self::assertArrayHasKey($schema.'Response', $spec['components']['schemas']);
            self::assertArrayHasKey($schema.'Collection', $spec['components']['schemas']);
        }

        self::assertSame('multipart/form-data', array_key_first($spec['paths']['/admin/products/{product}/images']['post']['requestBody']['content']));
        $lookup = $spec['paths']['/admin/product-groups/lookup']['get'];
        self::assertSame([200, 401, 403, 422], array_keys($lookup['responses']));
        self::assertSame('#/components/schemas/ProductGroupLookupResponse', $lookup['responses']['200']['content']['application/json']['schema']['$ref']);
        $groupItems = $spec['components']['schemas']['ProductGroupLookupResponse']['properties']['data'];
        self::assertSame(25, $groupItems['maxItems']);
        self::assertSame('#/components/schemas/ProductGroupSummary', $groupItems['items']['$ref']);
        self::assertContains('meta', $spec['components']['schemas']['ProductImageCollection']['required']);
        $imageOrder = $spec['paths']['/admin/products/{product}/images/order']['put'];
        self::assertSame('#/components/schemas/ProductImageOrderResponse', $imageOrder['responses']['200']['content']['application/json']['schema']['$ref']);
        self::assertSame('#/components/responses/ValidationFailed', $imageOrder['responses']['422']['$ref']);
        self::assertTrue($spec['components']['schemas']['ReorderProductImagesRequest']['properties']['image_ids']['uniqueItems']);
        self::assertSame(['options'], $spec['components']['schemas']['StoreAttributeRequest']['allOf'][0]['then']['required']);
        self::assertSame(['options'], $spec['components']['schemas']['UpdateAttributeRequest']['allOf'][0]['then']['required']);
        self::assertSame(Attribute::TYPES, $spec['components']['schemas']['Attribute']['properties']['type']['enum']);
        self::assertContains('is_visible_on_product_page', $spec['components']['schemas']['Attribute']['required']);
        self::assertContains('is_on_sale', $spec['components']['schemas']['Product']['required']);
        self::assertFalse($spec['components']['schemas']['StoreProductRequest']['properties']['is_on_sale']['default']);
        $productListParameters = array_column($spec['paths']['/admin/products']['get']['parameters'], null, 'name');
        self::assertArrayHasKey('is_on_sale', $productListParameters);
        self::assertSame('boolean', $productListParameters['is_on_sale']['schema']['type']);
        $publicCatalogParameters = array_column($spec['paths']['/catalog']['get']['parameters'], null, 'name');
        self::assertSame('boolean', $publicCatalogParameters['is_on_sale']['schema']['type']);
        self::assertFalse($publicCatalogParameters['is_on_sale']['required']);
        self::assertSame(65536, $publicCatalogParameters['attributes']['schema']['maxLength']);
        self::assertSame(
            '#/components/schemas/ProductFilterCountsResponse',
            $spec['paths']['/admin/products/filter-counts']['get']['responses']['200']['content']['application/json']['schema']['$ref'],
        );
        self::assertArrayNotHasKey('sku', $spec['components']['schemas']['StoreProductRequest']['properties']);
        self::assertArrayNotHasKey('sku', $spec['components']['schemas']['UpdateProductRequest']['properties']);
        $productExport = $spec['paths']['/admin/products/export']['get'];
        self::assertSame(
            'binary',
            $productExport['responses']['200']['content']['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']['schema']['format'],
        );
        self::assertSame(
            ['search', 'category_id', 'brand_id', 'is_active', 'is_on_sale', 'has_stock', 'price_from', 'price_to', 'sort', 'direction'],
            array_column($productExport['parameters'], 'name'),
        );
        $selectedExport = $spec['paths']['/admin/products/export']['post'];
        $selectedSchema = $selectedExport['requestBody']['content']['application/json']['schema'];
        self::assertSame(['skus'], $selectedSchema['required']);
        self::assertSame(1, $selectedSchema['properties']['skus']['minItems']);
        self::assertSame(1000, $selectedSchema['properties']['skus']['maxItems']);
        self::assertSame('string', $selectedSchema['properties']['skus']['items']['type']);
        self::assertSame('multipart/form-data', array_key_first($spec['paths']['/admin/products/import']['post']['requestBody']['content']));
        self::assertSame(
            '#/components/schemas/ProductImportResponse',
            $spec['paths']['/admin/products/import']['post']['responses']['202']['content']['application/json']['schema']['$ref'],
        );
        self::assertSame(
            ['pending', 'processing', 'completed', 'failed'],
            $spec['components']['schemas']['ProductImport']['properties']['status']['enum'],
        );
        self::assertContains('sku_prefix', $spec['components']['schemas']['Category']['required']);
        self::assertSame('^(?:[1-9]|[1-9][1-9])$', $spec['components']['schemas']['Category']['properties']['sku_prefix']['pattern']);
        self::assertArrayHasKey('AttributeValue', $spec['components']['schemas']);
        self::assertArrayHasKey('422', $spec['paths']['/admin/attributes/{attribute}']['delete']['responses']);
        self::assertNotEmpty($spec['paths']['/admin/attributes/{attribute}']['patch']['description']);
        self::assertSame(
            $spec['paths']['/admin/attributes/{attribute}']['patch']['description'],
            $spec['paths']['/admin/attributes/{attribute}']['put']['description'],
        );
    }
}
