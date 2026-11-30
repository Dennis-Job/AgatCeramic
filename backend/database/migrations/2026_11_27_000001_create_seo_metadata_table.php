<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seo_metadata', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->nullable()->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->nullable()->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('brand_id')->nullable()->unique()->constrained()->cascadeOnDelete();
            $table->string('title')->nullable();
            $table->string('description', 2000)->nullable();
            $table->string('og_title')->nullable();
            $table->string('og_description', 2000)->nullable();
            $table->foreignId('og_image_media_id')->nullable()->index()->constrained('media')->restrictOnDelete();
            $table->timestamps();
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE seo_metadata ADD CONSTRAINT seo_metadata_one_owner CHECK (num_nonnulls(product_id, category_id, brand_id) = 1)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('seo_metadata');
    }
};
