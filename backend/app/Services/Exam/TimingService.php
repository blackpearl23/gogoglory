<?php

namespace App\Services\Exam;

use App\Enums\EndReason;
use App\Enums\QuestionCategory;
use App\Exceptions\ApiException;
use App\Models\Attempt;
use App\Models\Question;
use App\Models\QuestionStat;
use App\Models\ScoringConfig;
use App\Services\Scoring\ScoringEngine;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Analisis waktu per soal (PRD F8). Nilai dikirim kumulatif bersama autosave; server menyimpan maksimum
 * (kirim ulang tidak menggandakan), menolak nilai negatif, dan membatasi total pada waktu pengerjaan.
 */
class TimingService
{
    public function __construct(
        private readonly ScoringEngine $engine,
        private readonly ReviewBankService $bank,
    ) {}

    /**
     * @param  array<string, mixed>|null  $incoming
     */
    public function merge(Attempt $attempt, ?array $incoming, float $usedSeconds): void
    {
        if ($incoming === null || $incoming === []) {
            return;
        }

        $timings = $attempt->timings ?? [];
        foreach ($incoming as $questionId => $value) {
            if (! in_array($questionId, $attempt->question_ids, true) || ! is_array($value)) {
                continue;
            }
            $current = $timings[$questionId] ?? ['sec' => 0, 'visits' => 0, 'changes' => 0];
            foreach (['sec', 'visits', 'changes'] as $field) {
                $number = $value[$field] ?? 0;
                if (! is_numeric($number) || $number < 0) {
                    throw ApiException::validation('Data waktu per soal tidak valid.');
                }
                $current[$field] = max((int) $current[$field], (int) round((float) $number));
            }
            $timings[$questionId] = $current;
        }

        $attempt->timings = $this->cap($timings, $attempt->duration_sec, $usedSeconds);
    }

    /**
     * Per soal ≤ durasi attempt; total ≤ waktu terpakai + 5 dtk, bila lewat diskalakan turun proporsional.
     *
     * @param  array<string, array{sec: int, visits: int, changes: int}>  $timings
     * @return array<string, array{sec: int, visits: int, changes: int}>
     */
    public function cap(array $timings, ?int $durationSec, float $usedSeconds): array
    {
        foreach ($timings as $id => $timing) {
            $timings[$id]['sec'] = min($timing['sec'], $durationSec ?? PHP_INT_MAX);
        }
        $total = array_sum(array_column($timings, 'sec'));
        if ($total > $usedSeconds + 5) {
            $factor = $usedSeconds / $total;
            foreach ($timings as $id => $timing) {
                $timings[$id]['sec'] = (int) floor($timing['sec'] * $factor);
            }
        }

        return $timings;
    }

    /**
     * Ringkasan untuk halaman hasil; null bila attempt lama tanpa data waktu.
     *
     * @param  Collection<int, Question>  $questions
     * @return array<string, mixed>|null
     */
    public function summary(Attempt $attempt, Collection $questions, ScoringConfig $config): ?array
    {
        $timings = $attempt->timings ?? [];
        if (! collect($timings)->contains(fn (array $t) => $t['sec'] > 0)) {
            return null;
        }

        $ideal = ScoringConfig::active()->idealSecondsPerQuestion();
        $slow = (float) $config->pace_slow_factor;
        $fast = (float) $config->pace_fast_factor;
        $threshold = (int) $config->tkp_review_threshold;

        $items = $questions->values()->map(fn (Question $question, int $index) => [
            'no' => $index + 1,
            'question' => $question,
            'key' => $attempt->answers[$question->id] ?? null,
            'sec' => (int) ($timings[$question->id]['sec'] ?? 0),
            'changes' => (int) ($timings[$question->id]['changes'] ?? 0),
            'good' => $this->bank->goodEnough($question, $attempt->answers[$question->id] ?? null, $threshold),
            'best' => $this->engine->isBest($question, $attempt->answers[$question->id] ?? null, $config),
        ]);

        $perCat = [];
        foreach (QuestionCategory::values() as $category) {
            $timed = $items->filter(fn (array $x) => $x['question']->category->value === $category && $x['sec'] > 0);
            if ($timed->isNotEmpty()) {
                $perCat[$category] = ['avgSec' => (int) round($timed->avg('sec')), 'count' => $timed->count()];
            }
        }

        $answered = $items->filter(fn (array $x) => $x['key'] !== null && $x['sec'] > 0);
        $isFast = fn (array $x) => $x['sec'] < $fast * $ideal;
        $isSlow = fn (array $x) => $x['sec'] > $slow * $ideal;
        $quadrants = [
            'fastCorrect' => $answered->filter(fn ($x) => $isFast($x) && $x['good'])->count(),
            'slowCorrect' => $answered->filter(fn ($x) => $isSlow($x) && $x['good'])->count(),
            'fastWrong' => $answered->filter(fn ($x) => $isFast($x) && ! $x['good'])->count(),
            'slowWrong' => $answered->filter(fn ($x) => $isSlow($x) && ! $x['good'])->count(),
        ];

        $emptyByTimeout = null;
        if ($attempt->end_reason === EndReason::Timeout) {
            $emptyByTimeout = collect(QuestionCategory::values())
                ->mapWithKeys(fn (string $category) => [$category => $items->filter(fn ($x) => $x['question']->category->value === $category && $x['key'] === null)->count()])
                ->filter()
                ->all() ?: null;
        }

        $tips = [];
        foreach ($perCat as $category => $stat) {
            if ($stat['avgSec'] > $slow * $ideal) {
                $tips[] = [
                    'text' => "Latih kecepatan {$category}: rata-ratamu ".$this->mmss($stat['avgSec']).'/soal, ideal '.$this->mmss($ideal).'. Coba latihan 10 soal dengan timer 9 menit.',
                    'action' => ['label' => "Latihan {$category}", 'to' => "/latihan/kategori/{$category}"],
                ];
            }
        }
        $rushed = $answered->filter(fn ($x) => $isFast($x) && ! $x['good']);
        if ($rushed->count() >= 3) {
            $top = $rushed->countBy(fn ($x) => $x['question']->subcategory)->sortDesc()->keys()->first();
            $tips[] = ['text' => "Kamu terburu-buru di {$top}. Baca ulang soal sebelum memilih."];
        }
        if ($emptyByTimeout !== null && array_sum($emptyByTimeout) >= 5) {
            $tips[] = ['text' => 'Strategi: lewati soal yang lebih dari 1,5 menit, lalu kembali di akhir.', 'action' => ['label' => 'Baca Manajemen Waktu', 'to' => '/materi/manajemen-waktu-cat']];
        }

        return [
            'idealSec' => $ideal,
            'slowFactor' => $slow,
            'fastFactor' => $fast,
            'perCat' => (object) $perCat,
            'slowest' => $items->filter(fn ($x) => $x['sec'] > 0)->sortByDesc('sec')->take(5)->values()->map(fn ($x) => [
                'no' => $x['no'],
                'questionId' => $x['question']->id,
                'category' => $x['question']->category->value,
                'subcategory' => $x['question']->subcategory,
                'sec' => $x['sec'],
                'status' => $x['key'] === null ? 'kosong' : ($x['best'] ? 'benar' : 'salah'),
            ])->all(),
            'quadrants' => $quadrants,
            'points' => $answered->values()->map(fn ($x) => ['no' => $x['no'], 'category' => $x['question']->category->value, 'sec' => $x['sec'], 'correct' => $x['good']])->all(),
            'emptyByTimeout' => $emptyByTimeout,
            'changedOften' => $items->filter(fn ($x) => $x['changes'] >= 3)->values()->map(fn ($x) => ['no' => $x['no'], 'questionId' => $x['question']->id, 'changes' => $x['changes'], 'finalCorrect' => $x['good']])->all(),
            'tips' => $tips,
        ];
    }

    /**
     * Rata-rata detik per soal per komponen sebuah attempt.
     *
     * @param  array<string, string>  $categoryById
     * @return array<string, int>
     */
    public function averageByCategory(Attempt $attempt, array $categoryById): array
    {
        $buckets = [];
        foreach ($attempt->timings ?? [] as $id => $timing) {
            if (($timing['sec'] ?? 0) > 0 && isset($categoryById[$id])) {
                $buckets[$categoryById[$id]][] = $timing['sec'];
            }
        }

        return array_map(fn (array $secs) => (int) round(array_sum($secs) / count($secs)), $buckets);
    }

    /**
     * Job harian: median waktu & % benar per soal dari jawaban terakhir tiap peserta.
     */
    public function computeQuestionStats(): int
    {
        $configs = ScoringConfig::query()->get()->keyBy('id');
        $last = [];

        Attempt::query()->where('status', 'submitted')->orderBy('finished_at')
            ->select(['id', 'user_id', 'scoring_config_id', 'question_ids', 'question_snapshot', 'answers', 'timings'])
            ->chunk(200, function (Collection $attempts) use (&$last, $configs) {
                $questions = Question::query()->whereIn('id', $attempts->pluck('question_ids')->flatten()->unique())->get()->keyBy('id');
                foreach ($attempts as $attempt) {
                    $config = $configs->get($attempt->scoring_config_id);
                    foreach ($attempt->answers as $id => $key) {
                        $question = $questions->get($id);
                        if (! $question || ! $config) {
                            continue;
                        }
                        $snapshot = $attempt->question_snapshot[$id] ?? null;
                        $q = $snapshot ? (clone $question)->forceFill(array_intersect_key($snapshot, array_flip(['options', 'answer']))) : $question;
                        $last[$id][$attempt->user_id] = ['sec' => $attempt->timings[$id]['sec'] ?? null, 'correct' => $this->engine->isBest($q, $key, $config)];
                    }
                }
            });

        DB::transaction(function () use ($last) {
            QuestionStat::query()->delete();
            foreach ($last as $id => $byUser) {
                $secs = collect($byUser)->pluck('sec')->filter(fn ($s) => $s !== null && $s > 0)->sort()->values();
                QuestionStat::query()->create([
                    'question_id' => $id,
                    'answered' => count($byUser),
                    'pct_correct' => (int) round(collect($byUser)->where('correct', true)->count() / count($byUser) * 100),
                    'median_sec' => $secs->isEmpty() ? null : $secs[intdiv($secs->count() - 1, 2)],
                    'computed_at' => now(),
                ]);
            }
        });

        return count($last);
    }

    private function mmss(int|float $seconds): string
    {
        return intdiv((int) $seconds, 60).':'.str_pad((string) ((int) round($seconds) % 60), 2, '0', STR_PAD_LEFT);
    }
}
