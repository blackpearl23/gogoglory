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
        Schema::create('attempts', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 16);
            $table->string('mode', 16);
            $table->string('title');
            $table->string('package_id', 40)->nullable();
            $table->string('scoring_config_id', 40);
            $table->json('question_ids');
            $table->json('answers');
            $table->json('flagged');
            $table->json('revealed');
            $table->string('status', 16);
            $table->unsignedInteger('duration_sec')->nullable();
            $table->unsignedInteger('active_sec')->default(0);
            $table->timestamp('run_started_at', 3)->nullable();
            $table->timestamp('paused_at')->nullable();
            $table->boolean('was_paused')->default(false);
            $table->timestamp('last_activity_at');
            $table->timestamp('finished_at')->nullable();
            $table->string('end_reason', 16)->nullable();
            $table->json('result')->nullable();
            $table->unsignedSmallInteger('total')->nullable();
            $table->unsignedSmallInteger('max_total')->nullable();
            $table->boolean('ranking_eligible')->default(false);
            $table->timestamps();

            $table->index(['user_id', 'status']);
            $table->index(['user_id', 'package_id']);
            $table->index(['status', 'paused_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('attempts');
    }
};
