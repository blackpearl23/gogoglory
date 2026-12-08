<?php

namespace App\Models;

use App\Enums\AttemptKind;
use App\Enums\AttemptMode;
use App\Enums\AttemptStatus;
use App\Enums\EndReason;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property list<string> $question_ids
 * @property array<string, string> $answers
 * @property list<string> $flagged
 * @property list<string> $revealed
 * @property AttemptKind $kind
 * @property AttemptMode $mode
 * @property AttemptStatus $status
 * @property EndReason|null $end_reason
 * @property Carbon|null $run_started_at
 * @property Carbon|null $paused_at
 * @property Carbon $last_activity_at
 * @property Carbon|null $finished_at
 * @property array<string, mixed>|null $result
 * @property array<string, array{sec: int, visits: int, changes: int}>|null $timings
 */
#[Fillable(['user_id', 'kind', 'mode', 'title', 'package_id', 'scoring_config_id', 'question_ids', 'question_snapshot', 'answers', 'timings', 'flagged', 'revealed', 'status', 'duration_sec', 'active_sec', 'run_started_at', 'paused_at', 'was_paused', 'last_activity_at'])]
class Attempt extends Model
{
    use HasUlids;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'kind' => AttemptKind::class,
            'mode' => AttemptMode::class,
            'status' => AttemptStatus::class,
            'end_reason' => EndReason::class,
            'question_ids' => 'array',
            'question_snapshot' => 'array',
            'answers' => 'array',
            'timings' => 'array',
            'flagged' => 'array',
            'revealed' => 'array',
            'result' => 'array',
            'duration_sec' => 'integer',
            'active_sec' => 'integer',
            'run_started_at' => 'datetime',
            'paused_at' => 'datetime',
            'last_activity_at' => 'datetime',
            'finished_at' => 'datetime',
            'was_paused' => 'boolean',
            'ranking_eligible' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<ScoringConfig, $this>
     */
    public function scoringConfig(): BelongsTo
    {
        return $this->belongsTo(ScoringConfig::class);
    }

    public function isSubmitted(): bool
    {
        return $this->status === AttemptStatus::Submitted;
    }

    /**
     * Detik aktif yang sudah terpakai (waktu jeda tidak dihitung).
     */
    public function usedSeconds(?Carbon $now = null): float
    {
        $now ??= now();
        $running = $this->status === AttemptStatus::InProgress && $this->run_started_at
            ? max(0, $this->run_started_at->diffInMilliseconds($now) / 1000)
            : 0;

        return $this->active_sec + $running;
    }

    public function remainingSeconds(?Carbon $now = null): ?float
    {
        if ($this->duration_sec === null) {
            return null;
        }

        return max(0, $this->duration_sec - $this->usedSeconds($now));
    }
}
