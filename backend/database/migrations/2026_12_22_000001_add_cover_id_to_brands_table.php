<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('brands', function (Blueprint $table): void {
            $table->foreignId('cover_id')->nullable()->constrained('media')->restrictOnDelete();
            $table->index('cover_id');
        });
    }

    public function down(): void
    {
        Schema::table('brands', function (Blueprint $table): void {
            $table->dropForeign(['cover_id']);
            $table->dropIndex(['cover_id']);
            $table->dropColumn('cover_id');
        });
    }
};
