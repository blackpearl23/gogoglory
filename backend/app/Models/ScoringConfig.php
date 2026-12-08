<?php

namespace App\Models;

use App\Models\Concerns\HasStringId;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property array{TWK: int, TIU: int, TKP: int} $composition
 * @property array{TWK: int, TIU: int, TKP: int, total: int} $passing
 */
#[Fillable(['id', 'year', 'label', 'group', 'duration_min', 'composition', 'passing', 'correct_point', 'wrong_point', 'tkp_min', 'tkp_max', 'notes', 'tkp_review_threshold', 'pace_slow_factor', 'pace_fast_factor'])]
class ScoringConfig extends Model
{
    use HasStringId;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'composition' => 'array',
            'passing' => 'array',
            'year' => 'integer',
            'duration_min' => 'integer',
            'correct_point' => 'integer',
            'wrong_point' => 'integer',
            'tkp_min' => 'integer',
            'tkp_max' => 'integer',
            'tkp_review_threshold' => 'integer',
            'pace_slow_factor' => 'float',
            'pace_fast_factor' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public static function active(): self
    {
        return self::query()->where('is_active', true)->firstOrFail();
    }

    public function totalQuestions(): int
    {
        return array_sum($this->composition);
    }

    /**
     * Tempo ideal per soal: durasi resmi ÷ jumlah soal resmi (100 menit ÷ 110 ≈ 55 detik).
     */
    public function idealSecondsPerQuestion(): int
    {
        return (int) round($this->duration_min * 60 / max(1, $this->totalQuestions()));
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return [
            'id' => $this->id,
            'year' => $this->year,
            'label' => $this->label,
            'group' => $this->group,
            'durationMin' => $this->duration_min,
            'composition' => $this->composition,
            'passing' => $this->passing,
            'correctPoint' => $this->correct_point,
            'wrongPoint' => $this->wrong_point,
            'tkpMin' => $this->tkp_min,
            'tkpMax' => $this->tkp_max,
            'notes' => $this->notes,
            'tkpReviewThreshold' => $this->tkp_review_threshold ?? 4,
            'paceSlowFactor' => (float) ($this->pace_slow_factor ?? 1.5),
            'paceFastFactor' => (float) ($this->pace_fast_factor ?? 0.5),
        ];
    }
}
