<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PRD Tahap 2: laporan soal (F1), Bank Kesalahan & bookmark (F2), impor & media (F3),
 * bantuan (F4), dokumen legal (F5), analitik (F6), statistik soal (F8).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('question_reports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('question_id', 40)->index();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('attempt_id', 26)->nullable();
            $table->string('category', 24);
            $table->text('message');
            $table->string('status', 16)->default('baru')->index();
            $table->text('admin_note')->nullable();
            $table->foreignId('handled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('seen_by_user_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'question_id', 'status']);
        });

        Schema::create('user_question_progress', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('question_id', 40);
            $table->string('category', 8);
            $table->string('subcategory_id', 40)->nullable();
            $table->string('review_status', 12)->nullable();
            $table->string('last_reason', 8)->nullable();
            $table->unsignedInteger('wrong_count')->default(0);
            $table->unsignedInteger('correct_streak')->default(0);
            $table->timestamp('last_answered_at');
            $table->string('last_attempt_id', 26)->nullable();

            $table->primary(['user_id', 'question_id']);
            $table->index(['user_id', 'review_status', 'category']);
        });

        Schema::create('bookmarks', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('question_id', 40);
            $table->timestamp('created_at')->nullable();

            $table->primary(['user_id', 'question_id']);
        });

        Schema::create('question_stats', function (Blueprint $table) {
            $table->string('question_id', 40)->primary();
            $table->unsignedInteger('answered');
            $table->unsignedTinyInteger('pct_correct');
            $table->unsignedInteger('median_sec')->nullable();
            $table->timestamp('computed_at');
        });

        Schema::create('import_batches', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('file_name');
            $table->string('mode', 8)->nullable();
            $table->unsignedInteger('total_rows')->default(0);
            $table->unsignedInteger('added')->default(0);
            $table->unsignedInteger('updated')->default(0);
            $table->unsignedInteger('skipped')->default(0);
            $table->string('status', 16)->default('preview');
            $table->json('created_ids')->nullable();
            $table->json('updated_ids')->nullable();
            $table->timestamps();
        });

        Schema::create('import_rows', function (Blueprint $table) {
            $table->id();
            $table->string('batch_id', 40)->index();
            $table->unsignedInteger('row_number');
            $table->json('payload');
            $table->string('status', 12);
            $table->json('messages');
            $table->timestamp('created_at')->nullable()->index();
        });

        Schema::create('media', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('path');
            $table->string('file_name');
            $table->unsignedInteger('size');
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('app_settings', function (Blueprint $table) {
            $table->string('key', 64)->primary();
            $table->text('value');
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('updated_at')->nullable();
        });

        Schema::create('faqs', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('category', 24);
            $table->string('question');
            $table->text('answer_md');
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('legal_documents', function (Blueprint $table) {
            $table->id();
            $table->string('type', 16);
            $table->unsignedSmallInteger('version');
            $table->longText('content_md');
            $table->text('change_summary');
            $table->timestamp('effective_at');
            $table->timestamps();

            $table->unique(['type', 'version']);
        });

        Schema::create('analytics_events', function (Blueprint $table) {
            $table->id();
            $table->string('name', 40);
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('anon_id', 64)->nullable();
            $table->json('props')->nullable();
            $table->string('path', 200)->default('');
            $table->timestamp('created_at')->index();

            $table->index(['name', 'created_at']);
        });
    }

    public function down(): void
    {
        foreach (['analytics_events', 'legal_documents', 'faqs', 'app_settings', 'media', 'import_rows', 'import_batches', 'question_stats', 'bookmarks', 'user_question_progress', 'question_reports'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
