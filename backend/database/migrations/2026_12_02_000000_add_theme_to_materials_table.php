<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Kategori materi disederhanakan menjadi TWK, TIU, TKP, SKB, Strategi.
 * TWK/TIU/TKP memakai subkategori tetap (materi | quick_win); tema bebas pindah ke kolom `theme`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->string('theme', 120)->default('')->after('subcategory');
        });

        // Subkategori lama TWK/TIU/TKP adalah tema bebas → pindahkan ke `theme`.
        DB::table('materials')->whereIn('category', ['TWK', 'TIU', 'TKP'])
            ->update(['theme' => DB::raw('subcategory'), 'subcategory' => 'materi']);

        // Hafalan & Ringkasan adalah materi cepat → Quick Win (default TWK).
        foreach (DB::table('materials')->whereIn('category', ['Hafalan', 'Ringkasan'])->get() as $m) {
            $target = in_array($m->subcategory, ['TWK', 'TIU', 'TKP'], true) ? $m->subcategory : 'TWK';
            DB::table('materials')->where('id', $m->id)->update([
                'category' => $target,
                'subcategory' => 'quick_win',
                'theme' => $target === $m->subcategory ? '' : $m->subcategory,
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->dropColumn('theme');
        });
    }
};
