<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Laporan peserta atas soal/pembahasan (PRD F1).
 *
 * @property Carbon|null $closed_at
 * @property Carbon|null $seen_by_user_at
 */
#[Fillable(['question_id', 'user_id', 'attempt_id', 'category', 'message', 'status', 'admin_note', 'handled_by', 'closed_at', 'seen_by_user_at'])]
class QuestionReport extends Model
{
    use HasUuids;

    public const CATEGORIES = ['kunci_salah', 'pembahasan_salah', 'soal_ambigu', 'typo', 'bobot_tkp', 'lainnya'];

    public const OPEN = ['baru', 'ditinjau'];

    public const CLOSING = ['diperbaiki', 'ditolak', 'duplikat'];

    /** Status yang wajib disertai catatan untuk peserta. */
    public const NEEDS_NOTE = ['diperbaiki', 'ditolak'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['closed_at' => 'datetime', 'seen_by_user_at' => 'datetime'];
    }

    /**
     * @param  Builder<QuestionReport>  $query
     */
    public function scopeOpen(Builder $query): void
    {
        $query->whereIn('status', self::OPEN);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handled_by');
    }

    /**
     * @return BelongsTo<Question, $this>
     */
    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function isUnseen(): bool
    {
        return $this->closed_at !== null && ($this->seen_by_user_at === null || $this->seen_by_user_at->lt($this->closed_at));
    }
}
