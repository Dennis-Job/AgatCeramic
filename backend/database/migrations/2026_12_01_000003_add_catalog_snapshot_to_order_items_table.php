<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table): void {
            // Historical IDs must survive deletion from the current catalog.
            $table->unsignedBigInteger('catalog_product_id')->nullable();
            $table->unsignedBigInteger('catalog_category_id')->nullable();
            $table->string('catalog_category_name')->nullable();
            $table->unsignedBigInteger('catalog_brand_id')->nullable();
            $table->string('catalog_brand_name')->nullable();
            $table->index('order_id');
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table): void {
            $table->dropIndex(['order_id']);
            $table->dropColumn(['catalog_product_id', 'catalog_category_id', 'catalog_category_name', 'catalog_brand_id', 'catalog_brand_name']);
        });
    }
};
