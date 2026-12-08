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
        Schema::create('scoring_configs', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->unsignedSmallInteger('year');
            $table->string('label');
            $table->string('group', 60);
            $table->unsignedSmallInteger('duration_min');
            $table->json('composition');
            $table->json('passing');
            $table->smallInteger('correct_point');
            $table->smallInteger('wrong_point');
            $table->smallInteger('tkp_min');
            $table->smallInteger('tkp_max');
            $table->text('notes');
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('scoring_configs');
    }
};
