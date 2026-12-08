<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Salinan teks, opsi, dan kunci/bobot setiap soal saat attempt dimulai. Mengedit soal di bank soal
 * tidak lagi mengubah penilaian, hasil, atau pembahasan attempt yang sudah ada.
 * Attempt lama (null) tetap memakai data soal terkini.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('attempts', function (Blueprint $table) {
            $table->json('question_snapshot')->nullable()->after('question_ids');
        });
    }

    public function down(): void
    {
        Schema::table('attempts', function (Blueprint $table) {
            $table->dropColumn('question_snapshot');
        });
    }
};
