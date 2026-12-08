<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pembahasan yang sudah dibuka akun free. Kuota dihitung per akun per hari (WIB),
 * bukan per attempt, sehingga tidak bisa diakali dengan mengulang latihan acak.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('explanation_unlocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('question_id', 40);
            $table->date('unlocked_on');
            $table->timestamps();

            $table->unique(['user_id', 'question_id']);
            $table->index(['user_id', 'unlocked_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('explanation_unlocks');
    }
};
