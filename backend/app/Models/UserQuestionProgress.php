<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Satu baris per pasangan user–soal: status Bank Kesalahan (PRD F2).
 *
 * @property Carbon $last_answered_at
 */
#[Fillable(['user_id', 'question_id', 'category', 'subcategory_id', 'review_status', 'last_reason', 'wrong_count', 'correct_streak', 'last_answered_at', 'last_attempt_id'])]
class UserQuestionProgress extends Model
{
    protected $table = 'user_question_progress';

    public $timestamps = false;

    public $incrementing = false;

    /** Kunci gabungan (user_id, question_id): simpan lewat query builder, bukan save(). */
    protected $primaryKey = null;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['last_answered_at' => 'datetime', 'wrong_count' => 'integer', 'correct_streak' => 'integer'];
    }

    /**
     * @return BelongsTo<Question, $this>
     */
    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }
}
