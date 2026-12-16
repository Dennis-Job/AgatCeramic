<?php

use App\Http\Controllers\Api\V1\BannerController;
use App\Http\Controllers\Api\V1\BrandController;
use App\Http\Controllers\Api\V1\CallbackRequestController;
use App\Http\Controllers\Api\V1\CartController;
use App\Http\Controllers\Api\V1\CartItemController;
use App\Http\Controllers\Api\V1\CatalogController;
use App\Http\Controllers\Api\V1\CategoryController;
use App\Http\Controllers\Api\V1\CollectionController;
use App\Http\Controllers\Api\V1\EmailRequestController;
use App\Http\Controllers\Api\V1\HomePageController;
use App\Http\Controllers\Api\V1\LegalDocumentController;
use App\Http\Controllers\Api\V1\OrderController;
use App\Http\Controllers\Api\V1\PageController;
use App\Http\Controllers\Api\V1\PartnerRequestController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\SeoRedirectController;
use App\Http\Controllers\Api\V1\SiteAppearanceController;
use App\Http\Controllers\Api\V1\SitemapController;
use App\Http\Controllers\Api\V1\SiteSettingController;
use App\Http\Controllers\Api\V1\SliderController;
use App\Http\Controllers\Api\V1\StoreController;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

/*
|--------------------------------------------------------------------------
| Public API v1 Routes
|--------------------------------------------------------------------------
|
| Public storefront endpoints never require an administrator session.
|
*/

// Guest cart and checkout use X-Cart-Token instead of session cookies.
Route::withoutMiddleware([EnsureFrontendRequestsAreStateful::class])->group(function (): void {
    Route::get('cart', [CartController::class, 'show'])->name('cart.show');
    Route::post('cart', [CartController::class, 'store'])->name('cart.store');
    Route::post('cart/items', [CartItemController::class, 'store'])->name('cart.items.store');
    Route::patch('cart/items/{item}', [CartItemController::class, 'update'])->name('cart.items.update');
    Route::delete('cart/items/{item}', [CartItemController::class, 'destroy'])->name('cart.items.destroy');
    Route::post('orders', [OrderController::class, 'store'])->middleware('throttle:order-create')->name('orders.store');
});

Route::get('site-settings', [SiteSettingController::class, 'show'])->name('site-settings.show');
Route::get('home-page', [HomePageController::class, 'show'])->name('home-page.show');
Route::get('site-appearance', [SiteAppearanceController::class, 'show'])->name('site-appearance.show');
Route::get('catalog', [CatalogController::class, 'index'])->name('catalog.index');
Route::get('catalog/filter-options', [CatalogController::class, 'filterOptions'])->name('catalog.filter-options');
Route::get('catalog/brand-navigation', [CatalogController::class, 'brandNavigation'])->name('catalog.brand-navigation');
Route::get('categories', [CategoryController::class, 'index'])->name('categories.index');
Route::get('categories/{slug}', [CategoryController::class, 'show'])->where('slug', '[a-z0-9]+(?:-[a-z0-9]+)*')->name('categories.show');
Route::get('brands', [BrandController::class, 'index'])->name('brands.index');
Route::get('brands/{slug}', [BrandController::class, 'show'])->where('slug', '[a-z0-9]+(?:-[a-z0-9]+)*')->name('brands.show');
Route::get('collections', [CollectionController::class, 'index'])->name('collections.index');
Route::get('brands/{brand}/collections/{slug}', [CollectionController::class, 'show'])
    ->where(['brand' => '[a-z0-9]+(?:-[a-z0-9]+)*', 'slug' => '[a-z0-9]+(?:-[a-z0-9]+)*'])->name('collections.show');
Route::get('products/{slug}', [ProductController::class, 'show'])->name('products.show');
Route::get('seo/redirect', [SeoRedirectController::class, 'show'])->name('seo.redirect.show');
Route::get('seo/sitemap', [SitemapController::class, 'show'])->name('seo.sitemap.show');
Route::get('pages', [PageController::class, 'index'])->name('pages.index');
Route::get('banners', [BannerController::class, 'index'])->name('banners.index');
Route::get('sliders/{slug}', [SliderController::class, 'show'])->name('sliders.show');
Route::get('stores', [StoreController::class, 'index'])->name('stores.index');
Route::get('pages/{slug}', [PageController::class, 'show'])->name('pages.show');
Route::get('legal-documents/{type}', [LegalDocumentController::class, 'show'])->name('legal-documents.show');
Route::post('callback-requests', [CallbackRequestController::class, 'store'])
    ->middleware('throttle:callback-request')
    ->name('callback-requests.store');
Route::post('email-requests', [EmailRequestController::class, 'store'])
    ->middleware('throttle:email-request')
    ->name('email-requests.store');
Route::post('partner-requests', [PartnerRequestController::class, 'store'])
    ->middleware('throttle:partner-request')
    ->name('partner-requests.store');
