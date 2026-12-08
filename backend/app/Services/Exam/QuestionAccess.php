<?php

namespace App\Services\Exam;

use App\Enums\AttemptStatus;
use App\Models\Attempt;
use App\Models\User;

/**
 * Peserta hanya boleh melaporkan / menyimpan soal yang sudah pernah ia lihat jawabannya:
 * ada di attempt miliknya yang selesai, atau sudah dicek di mode belajar.
 */
class QuestionAccess
{
    public function hasSeen(User $user, string $questionId): bool
    {
        // CAST ke TEXT agar pencarian di kolom JSON portabel (PostgreSQL & SQLite). ID soal tervalidasi.
        $needle = '%"'.$questionId.'"%';

        return Attempt::query()
            ->where('user_id', $user->id)
            ->whereRaw('CAST(question_ids AS TEXT) LIKE ?', [$needle])
            ->where(fn ($query) => $query
                ->where('status', AttemptStatus::Submitted)
                ->orWhereRaw('CAST(revealed AS TEXT) LIKE ?', [$needle]))
            ->exists();
    }
}
