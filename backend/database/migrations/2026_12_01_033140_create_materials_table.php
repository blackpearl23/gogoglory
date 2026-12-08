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
        Schema::create('materials', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('slug')->unique();
            $table->string('title');
            $table->string('category', 16)->index();
            $table->string('subcategory', 120)->default('');
            $table->string('level', 16);
            $table->boolean('is_premium')->default(false);
            $table->string('source')->default('');
            $table->unsignedSmallInteger('read_minutes')->default(5);
            $table->longText('content');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('materials');
    }
};
