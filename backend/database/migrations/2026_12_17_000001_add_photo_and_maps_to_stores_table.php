<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table): void {
            $table->foreignId('image_media_id')->nullable()->constrained('media')->restrictOnDelete();
            $table->index('image_media_id');
            $table->jsonb('map_embeds')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table): void {
            $table->dropForeign(['image_media_id']);
            $table->dropIndex(['image_media_id']);
            $table->dropColumn(['image_media_id', 'map_embeds']);
        });
    }
};
