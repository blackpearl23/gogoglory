<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PRD Tahap 2: kolom tambahan untuk login Google & legal (users), impor CSV (questions),
 * analisis waktu (attempts), dan parameter Bank Kesalahan/tempo (scoring_configs).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Akun Google tidak punya password.
            $table->string('password')->nullable()->change();
            $table->string('google_sub', 64)->nullable()->unique()->after('email');
            $table->unsignedSmallInteger('terms_version')->default(0);
            $table->unsignedSmallInteger('privacy_version')->default(0);
            $table->timestamp('consented_at')->nullable();
            $table->timestamp('deletion_requested_at')->nullable()->index();
            $table->timestamp('anonymized_at')->nullable();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('external_code', 40)->nullable()->unique();
            $table->json('option_explanations')->nullable();
            $table->string('image_url', 1000)->nullable();
            $table->json('tags')->nullable();
            $table->string('import_batch_id', 40)->nullable()->index();
            $table->timestamp('key_updated_at')->nullable();
        });

        Schema::table('attempts', function (Blueprint $table) {
            // {questionId: {sec, visits, changes}} — kumulatif, dikirim bersama autosave.
            $table->json('timings')->nullable();
        });

        Schema::table('scoring_configs', function (Blueprint $table) {
            $table->unsignedTinyInteger('tkp_review_threshold')->default(4);
            $table->decimal('pace_slow_factor', 4, 2)->default(1.5);
            $table->decimal('pace_fast_factor', 4, 2)->default(0.5);
        });
    }

    public function down(): void
    {
        Schema::table('scoring_configs', fn (Blueprint $table) => $table->dropColumn(['tkp_review_threshold', 'pace_slow_factor', 'pace_fast_factor']));
        Schema::table('attempts', fn (Blueprint $table) => $table->dropColumn('timings'));
        Schema::table('questions', function (Blueprint $table) {
            $table->dropUnique(['external_code']);
            $table->dropIndex(['import_batch_id']);
            $table->dropColumn(['external_code', 'option_explanations', 'image_url', 'tags', 'import_batch_id', 'key_updated_at']);
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['google_sub']);
            $table->dropIndex(['deletion_requested_at']);
            $table->dropColumn(['google_sub', 'terms_version', 'privacy_version', 'consented_at', 'deletion_requested_at', 'anonymized_at']);
        });
    }
};
