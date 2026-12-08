<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Statistik jawaban per soal (median waktu, % benar), dihitung job harian (PRD F8).
 */
#[Fillable(['question_id', 'answered', 'pct_correct', 'median_sec', 'computed_at'])]
class QuestionStat extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $primaryKey = 'question_id';

    protected $keyType = 'string';

    /** Median & % benar baru ditampilkan ke peserta bila penjawab ≥ angka ini. */
    public const MIN_ANSWERED = 30;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['computed_at' => 'datetime', 'answered' => 'integer', 'pct_correct' => 'integer', 'median_sec' => 'integer'];
    }

    /**
     * @return array{answered: int, pctCorrect: int, medianSec: int|null}
     */
    public function toContract(): array
    {
        return ['answered' => $this->answered, 'pctCorrect' => $this->pct_correct, 'medianSec' => $this->median_sec];
    }
}
