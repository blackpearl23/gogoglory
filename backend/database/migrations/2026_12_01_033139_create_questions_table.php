<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('questions', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('category', 8);
            $table->string('subcategory', 120);
            $table->string('level', 16);
            $table->text('text');
            $table->json('options');
            $table->string('answer', 4)->nullable();
            $table->text('explanation');
            $table->string('reference')->default('');
            $table->boolean('is_premium')->default(false);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_reviewed')->default(false);
            $table->timestamps();

            $table->index(['category', 'is_active', 'is_reviewed']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('questions');
    }
};
