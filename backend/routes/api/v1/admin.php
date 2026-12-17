<?php

use App\Http\Controllers\Api\V1\Admin\AdminUserController;
use App\Http\Controllers\Api\V1\Admin\AttributeController;
use App\Http\Controllers\Api\V1\Admin\AttributeGroupController;
use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\BannerController;
use App\Http\Controllers\Api\V1\Admin\BrandController;
use App\Http\Controllers\Api\V1\Admin\CatalogSalesReportController;
use App\Http\Controllers\Api\V1\Admin\CategoryAttributeController;
use App\Http\Controllers\Api\V1\Admin\CategoryController;
use App\Http\Controllers\Api\V1\Admin\ComplianceApprovalController;
use App\Http\Controllers\Api\V1\Admin\ContactAssignmentController;
use App\Http\Controllers\Api\V1\Admin\ContactRequestController;
use App\Http\Controllers\Api\V1\Admin\ContactStatisticsController;
use App\Http\Controllers\Api\V1\Admin\ContentCatalogProductController;
use App\Http\Controllers\Api\V1\Admin\ContentPreviewController;
use App\Http\Controllers\Api\V1\Admin\HomePageController;
use App\Http\Controllers\Api\V1\Admin\LegalDocumentController;
use App\Http\Controllers\Api\V1\Admin\MediaController;
use App\Http\Controllers\Api\V1\Admin\MonthlyAnalyticsReportController;
use App\Http\Controllers\Api\V1\Admin\NotificationCountsController;
use App\Http\Controllers\Api\V1\Admin\OrderAnalyticsController;
use App\Http\Controllers\Api\V1\Admin\OrderAssignmentController;
use App\Http\Controllers\Api\V1\Admin\OrderController;
use App\Http\Controllers\Api\V1\Admin\OrderStatisticsController;
use App\Http\Controllers\Api\V1\Admin\PageController;
use App\Http\Controllers\Api\V1\Admin\PaidSalesAnalyticsController;
use App\Http\Controllers\Api\V1\Admin\PermissionController;
use App\Http\Controllers\Api\V1\Admin\ProductAttributeValueController;
use App\Http\Controllers\Api\V1\Admin\ProductCollectionController;
use App\Http\Controllers\Api\V1\Admin\ProductController;
use App\Http\Controllers\Api\V1\Admin\ProductExportController;
use App\Http\Controllers\Api\V1\Admin\ProductGroupController;
use App\Http\Controllers\Api\V1\Admin\ProductGroupImportController;
use App\Http\Controllers\Api\V1\Admin\ProductImageController;
use App\Http\Controllers\Api\V1\Admin\ProductImageImportController;
use App\Http\Controllers\Api\V1\Admin\ProductImportController;
use App\Http\Controllers\Api\V1\Admin\ProductPriceStatusImportController;
use App\Http\Controllers\Api\V1\Admin\ProductRelationController;
use App\Http\Controllers\Api\V1\Admin\RoleController;
use App\Http\Controllers\Api\V1\Admin\SeoAiDraftController;
use App\Http\Controllers\Api\V1\Admin\SeoMetadataController;
use App\Http\Controllers\Api\V1\Admin\SeoRedirectController;
use App\Http\Controllers\Api\V1\Admin\SiteAppearanceController;
use App\Http\Controllers\Api\V1\Admin\SiteSettingController;
use App\Http\Controllers\Api\V1\Admin\SliderController;
use App\Http\Controllers\Api\V1\Admin\StoreController;
use App\Models\Order;
use App\Models\SeoMetadata;
use App\Models\SeoRedirect;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Admin API v1 Routes
|--------------------------------------------------------------------------
|
| This file is loaded inside the auth:sanctum and active_admin route group.
| Authorization policies for individual administrative operations are added
| in TASK-024.
|
*/

Route::get('users/roles', [AdminUserController::class, 'roles'])->name('users.roles');
Route::apiResource('users', AdminUserController::class);
Route::get('roles/permissions', [RoleController::class, 'permissions'])->name('roles.permissions');
Route::apiResource('roles', RoleController::class);
Route::apiResource('permissions', PermissionController::class)->only(['index', 'show']);
Route::apiResource('audit-logs', AuditLogController::class)->only(['index', 'show']);
Route::apiResource('pages', PageController::class);
Route::get('content/catalog-products', [ContentCatalogProductController::class, 'index'])->name('content.catalog-products.index');
Route::get('content-preview/{slug}', ContentPreviewController::class)->name('content-preview.show');
Route::post('pages/{page}/publish', [PageController::class, 'publish'])->name('pages.publish');
Route::get('home-page', [HomePageController::class, 'show'])->name('home-page.show');
Route::patch('home-page', [HomePageController::class, 'update'])->name('home-page.update');
Route::post('home-page/publish', [HomePageController::class, 'publish'])->name('home-page.publish');
Route::get('site-appearance', [SiteAppearanceController::class, 'show'])->name('site-appearance.show');
Route::patch('site-appearance', [SiteAppearanceController::class, 'update'])->name('site-appearance.update');
Route::post('site-appearance/publish', [SiteAppearanceController::class, 'publish'])->name('site-appearance.publish');
Route::apiResource('banners', BannerController::class);
Route::apiResource('media', MediaController::class)->parameters(['media' => 'media']);
Route::prefix('seo-metadata')->as('seo-metadata.')->can('manage', SeoMetadata::class)->group(function (): void {
    Route::get('images', [SeoMetadataController::class, 'images'])->name('images');
    Route::get('ai-drafts', [SeoAiDraftController::class, 'capability'])->name('ai-drafts.capability');
    Route::get('{type}', [SeoMetadataController::class, 'index'])->name('index');
    Route::get('{type}/{id}', [SeoMetadataController::class, 'show'])->whereNumber('id')->name('show');
    Route::put('{type}/{id}', [SeoMetadataController::class, 'update'])->whereNumber('id')->name('update');
    Route::post('{type}/{id}/ai-drafts', [SeoAiDraftController::class, 'generate'])
        ->whereNumber('id')->middleware('throttle:seo-ai-drafts')->name('ai-drafts.generate');
});
Route::prefix('seo/redirects')->as('seo.redirects.')->can('manage', SeoRedirect::class)->group(function (): void {
    Route::get('/', [SeoRedirectController::class, 'index'])->name('index');
    Route::post('/', [SeoRedirectController::class, 'store'])->name('store');
    Route::patch('{seoRedirect}', [SeoRedirectController::class, 'update'])->whereNumber('seoRedirect')->name('update');
    Route::delete('{seoRedirect}', [SeoRedirectController::class, 'destroy'])->whereNumber('seoRedirect')->name('destroy');
});
Route::get('sliders/banner-options', [SliderController::class, 'bannerOptions'])->name('sliders.banner-options');
Route::apiResource('sliders', SliderController::class);
Route::put('stores/{store}/working-hours', [StoreController::class, 'replaceWorkingHours'])->name('stores.working-hours.replace');
Route::apiResource('stores', StoreController::class);
Route::get('site-settings', [SiteSettingController::class, 'show'])->name('site-settings.show');
Route::patch('site-settings', [SiteSettingController::class, 'update'])->name('site-settings.update');
Route::get('legal-documents', [LegalDocumentController::class, 'index'])->name('legal-documents.index');
Route::post('legal-documents', [LegalDocumentController::class, 'store'])->name('legal-documents.store');
Route::patch('legal-documents/{legalDocumentVersion}', [LegalDocumentController::class, 'update'])->name('legal-documents.update');
Route::post('legal-documents/{legalDocumentVersion}/publish', [LegalDocumentController::class, 'publish'])->name('legal-documents.publish');
Route::get('compliance-approvals', [ComplianceApprovalController::class, 'index'])->name('compliance-approvals.index');
Route::post('compliance-approvals', [ComplianceApprovalController::class, 'store'])->name('compliance-approvals.store');

Route::get('notification-counts', NotificationCountsController::class)->name('notification-counts.index');

Route::patch('contact-requests/{contactRequest}/assignee', [ContactAssignmentController::class, 'update'])
    ->name('contact-requests.assignee.update');
Route::get('contact-assignees', [ContactAssignmentController::class, 'candidates'])->name('contact-assignees.index');
Route::get('contact-statuses', [ContactRequestController::class, 'statuses'])->name('contact-statuses.index');
Route::get('contact-workflow', [ContactRequestController::class, 'workflow'])->name('contact-workflow.index');
Route::get('contact-request-counts', [ContactRequestController::class, 'counts'])->name('contact-request-counts.index');
Route::get('contact-statistics', ContactStatisticsController::class)->name('contact-statistics.index');
Route::get('contact-requests', [ContactRequestController::class, 'index'])->name('contact-requests.index');
Route::get('contact-requests/{contactRequest}', [ContactRequestController::class, 'show'])->name('contact-requests.show');
Route::patch('contact-requests/{contactRequest}/status', [ContactRequestController::class, 'updateStatus'])
    ->name('contact-requests.status.update');
Route::get('contact-requests/{contactRequest}/status-history', [ContactRequestController::class, 'statusHistory'])
    ->name('contact-requests.status-history.index');
Route::get('contact-requests/{contactRequest}/comments', [ContactRequestController::class, 'comments'])
    ->name('contact-requests.comments.index');
Route::post('contact-requests/{contactRequest}/comments', [ContactRequestController::class, 'storeComment'])
    ->name('contact-requests.comments.store');
Route::get('order-statuses', [OrderController::class, 'statuses'])->name('order-statuses.index');
Route::get('order-status-counts', [OrderController::class, 'counts'])->name('order-status-counts.index');
Route::get('order-statistics', OrderStatisticsController::class)->name('order-statistics.index');
Route::get('analytics/orders', OrderAnalyticsController::class)->name('analytics.orders.index');
Route::get('analytics/paid-sales', PaidSalesAnalyticsController::class)->name('analytics.paid-sales.index');
Route::get('analytics/monthly-report', MonthlyAnalyticsReportController::class)
    ->can('viewAnalytics', Order::class)->name('analytics.monthly-report.index');
Route::get('analytics/catalog-sales', CatalogSalesReportController::class)
    ->can('viewAnalytics', Order::class)->name('analytics.catalog-sales.index');
Route::get('orders', [OrderController::class, 'index'])->name('orders.index');
Route::get('order-summaries', [OrderController::class, 'summaries'])->name('order-summaries.index');
Route::get('order-assignees', [OrderAssignmentController::class, 'candidates'])->name('order-assignees.index');
Route::patch('orders/{order}/assignee', [OrderAssignmentController::class, 'update'])->name('orders.assignee.update');
Route::get('orders/{order}', [OrderController::class, 'show'])->name('orders.show');
Route::patch('orders/{order}/status', [OrderController::class, 'updateStatus'])->name('orders.status.update');
Route::get('orders/{order}/status-history', [OrderController::class, 'statusHistory'])->name('orders.status-history.index');
Route::get('orders/{order}/comments', [OrderController::class, 'comments'])->name('orders.comments.index');
Route::post('orders/{order}/comments', [OrderController::class, 'storeComment'])->name('orders.comments.store');
Route::patch('orders/{order}/payment', [OrderController::class, 'updatePayment'])->name('orders.payment.update');
Route::get('categories/overview', [CategoryController::class, 'overview'])->name('categories.overview');
Route::get('categories/tree', [CategoryController::class, 'tree'])->name('categories.tree');
Route::get('categories/{category}/attributes', [CategoryAttributeController::class, 'index'])->name('categories.attributes.index');
Route::get('categories/{category}/assignments', [CategoryAttributeController::class, 'assignments'])->name('categories.assignments.index');
Route::put('categories/{category}/assignments', [CategoryAttributeController::class, 'replaceAssignments'])->name('categories.assignments.replace');
Route::put('categories/{category}/attributes', [CategoryAttributeController::class, 'replace'])->name('categories.attributes.replace');
Route::get('categories/{category}/attribute-groups', [CategoryAttributeController::class, 'groups'])->name('categories.attribute-groups.index');
Route::put('categories/{category}/attribute-groups', [CategoryAttributeController::class, 'replaceGroups'])->name('categories.attribute-groups.replace');
Route::apiResource('categories', CategoryController::class);
Route::apiResource('attribute-groups', AttributeGroupController::class);
Route::apiResource('attributes', AttributeController::class);
Route::get('brands/options', [BrandController::class, 'options'])->name('brands.options');
Route::apiResource('brands', BrandController::class);
Route::apiResource('collections', ProductCollectionController::class);
Route::get('products/filter-counts', [ProductController::class, 'filterCounts'])->name('products.filter-counts');
Route::get('products/export', ProductExportController::class)->name('products.export');
Route::post('products/export', ProductExportController::class)->name('products.export-selected');
Route::get('products/import-template', [ProductImportController::class, 'template'])->name('products.import-template');
Route::post('products/import', [ProductImportController::class, 'store'])->name('products.import');
Route::get('product-imports/{productImport}', [ProductImportController::class, 'show'])->name('product-imports.show');
Route::get('product-imports/{productImport}/errors', [ProductImportController::class, 'errors'])->name('product-imports.errors');
Route::get('products/price-status-template', [ProductPriceStatusImportController::class, 'template'])->name('products.price-status-template');
Route::post('products/price-status-import', [ProductPriceStatusImportController::class, 'store'])->name('products.price-status-import');
Route::get('product-price-status-imports/{productImport}', [ProductPriceStatusImportController::class, 'show'])->name('product-price-status-imports.show');
Route::get('product-price-status-imports/{productImport}/errors', [ProductPriceStatusImportController::class, 'errors'])->name('product-price-status-imports.errors');
Route::get('products/group-import-template', [ProductGroupImportController::class, 'template'])->name('products.group-import-template');
Route::post('products/group-import', [ProductGroupImportController::class, 'store'])->name('products.group-import');
Route::get('product-group-imports/{productImport}', [ProductGroupImportController::class, 'show'])->name('product-group-imports.show');
Route::get('product-group-imports/{productImport}/errors', [ProductGroupImportController::class, 'errors'])->name('product-group-imports.errors');
Route::post('product-image-imports', [ProductImageImportController::class, 'store'])->name('product-image-imports.store');
Route::get('product-image-imports/{productImageImport}', [ProductImageImportController::class, 'show'])->name('product-image-imports.show');
Route::get('product-image-imports/{productImageImport}/errors', [ProductImageImportController::class, 'errors'])->name('product-image-imports.errors');
Route::apiResource('products', ProductController::class);
Route::get('product-groups/lookup', [ProductGroupController::class, 'lookup'])->name('product-groups.lookup');
Route::apiResource('product-groups', ProductGroupController::class);
Route::get('products/{product}/attributes', [ProductAttributeValueController::class, 'index'])->name('products.attributes.index');
Route::put('products/{product}/attributes', [ProductAttributeValueController::class, 'replace'])->name('products.attributes.replace');
Route::get('products/{product}/images', [ProductImageController::class, 'index'])->name('products.images.index');
Route::post('products/{product}/images', [ProductImageController::class, 'store'])->name('products.images.store');
Route::put('products/{product}/images/order', [ProductImageController::class, 'reorder'])->name('products.images.reorder');
Route::patch('products/{product}/images/{image}', [ProductImageController::class, 'update'])->name('products.images.update');
Route::delete('products/{product}/images/{image}', [ProductImageController::class, 'destroy'])->name('products.images.destroy');
Route::get('products/{product}/relations', [ProductRelationController::class, 'index'])->name('products.relations.index');
Route::get('products/{product}/relation-candidates', [ProductRelationController::class, 'candidates'])->name('products.relations.candidates');
Route::put('products/{product}/relations', [ProductRelationController::class, 'replace'])->name('products.relations.replace');
