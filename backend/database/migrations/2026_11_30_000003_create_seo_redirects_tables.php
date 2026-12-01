<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seo_redirects', function (Blueprint $table): void {
            $table->id();
            $table->string('source_path', 1024)->unique();
            $table->string('target_path', 1024);
            $table->timestamps();
        });

        Schema::create('seo_redirect_aliases', function (Blueprint $table): void {
            $table->id();
            $table->string('source_path', 1024)->unique();
            $table->foreignId('product_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->foreignId('brand_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->foreignId('product_collection_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->foreignId('page_id')->nullable()->index()->constrained()->cascadeOnDelete();
            $table->foreignId('slider_id')->nullable()->index()->constrained()->cascadeOnDelete();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE seo_redirects ADD CONSTRAINT seo_redirects_distinct_paths CHECK (source_path <> target_path)');
            DB::statement('ALTER TABLE seo_redirect_aliases ADD CONSTRAINT seo_redirect_aliases_one_owner CHECK (num_nonnulls(product_id, category_id, brand_id, product_collection_id, page_id, slider_id) = 1)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('seo_redirect_aliases');
        Schema::dropIfExists('seo_redirects');
    }
};
