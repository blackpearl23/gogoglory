<?php

namespace App\Services\Exam;

use App\Enums\QuestionCategory;
use App\Models\Question;
use App\Models\UserQuestionProgress;
use Illuminate\Support\Carbon;

/**
 * Bank Kesalahan (PRD F2). Siklus: salah/kosong → aktif (streak 0); benar → streak + 1;
 * streak ≥ 2 → dikuasai; salah lagi → aktif kembali. Benar di latihan mana pun ikut menambah streak.
 * Sama dengan src/mocks/progress.ts.
 */
class ReviewBankService
{
    public const MASTERY_STREAK = 2;

    /**
     * "Benar" untuk bank: TWK/TIU sesuai kunci; TKP bobot ≥ ambang (default 4).
     */
    public function goodEnough(Question $question, ?string $key, int $tkpThreshold): bool
    {
        if ($key === null || $key === '') {
            return false;
        }
        if ($question->category === QuestionCategory::Tkp) {
            return (int) (collect($question->options)->firstWhere('key', $key)['score'] ?? 0) >= $tkpThreshold;
        }

        return $key === $question->answer;
    }

    public function record(int $userId, string $attemptId, Question $question, ?string $key, int $tkpThreshold, ?Carbon $at = null): void
    {
        $at ??= now();
        $good = $this->goodEnough($question, $key, $tkpThreshold);
        $where = ['user_id' => $userId, 'question_id' => $question->id];
        $row = UserQuestionProgress::query()->where($where)->first();

        // Soal yang belum pernah salah tidak perlu baris baru.
        if ($row === null && $good) {
            return;
        }

        $streak = (int) ($row?->correct_streak ?? 0);
        $status = $row?->review_status;
        $values = ['last_answered_at' => $at, 'last_attempt_id' => $attemptId];

        if ($good) {
            $streak++;
            $values['correct_streak'] = $streak;
            if ($status === 'aktif' && $streak >= self::MASTERY_STREAK) {
                $values['review_status'] = 'dikuasai';
            }
        } else {
            $values += [
                'correct_streak' => 0,
                'wrong_count' => (int) ($row?->wrong_count ?? 0) + 1,
                'last_reason' => $key ? 'salah' : 'kosong',
                'review_status' => 'aktif',
            ];
        }

        if ($row === null) {
            UserQuestionProgress::query()->insert([
                ...$where,
                'category' => $question->category->value,
                'subcategory_id' => $question->subcategory_id,
                'wrong_count' => 0,
                ...$values,
            ]);
        } else {
            UserQuestionProgress::query()->where($where)->update($values);
        }
    }
}
