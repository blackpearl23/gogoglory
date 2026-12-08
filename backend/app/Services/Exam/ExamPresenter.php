<?php

namespace App\Services\Exam;

use App\Enums\AttemptStatus;
use App\Models\Attempt;
use App\Models\ExplanationUnlock;
use App\Models\Question;
use App\Models\QuestionStat;
use App\Models\ScoringConfig;
use App\Models\User;
use App\Models\UserQuestionProgress;
use App\Services\Scoring\ScoringEngine;
use Closure;
use Illuminate\Support\Collection;

/**
 * Membentuk DTO mesin ujian sesuai kontrak frontend (src/contracts/types.ts).
 */
class ExamPresenter
{
    public function __construct(
        private readonly AttemptService $attempts,
        private readonly ScoringEngine $engine,
        private readonly TimingService $timing,
    ) {}

    /**
     * Sesi ujian — TANPA kunci jawaban maupun bobot TKP.
     *
     * @return array<string, mixed>
     */
    public function session(Attempt $attempt, User $user): array
    {
        $now = now();
        $questions = $this->attempts->questionsFor($attempt);
        $byId = $questions->keyBy('id');
        $remaining = $attempt->remainingSeconds($now);
        $config = $this->configFor($attempt);

        return [
            'id' => $attempt->id,
            'title' => $attempt->title,
            'kind' => $attempt->kind->value,
            'mode' => $attempt->mode->value,
            'status' => $attempt->status->value,
            'questions' => $questions->map(fn (Question $question) => [
                'id' => $question->id,
                'category' => $question->category->value,
                'subcategory' => $question->subcategory,
                'imageUrl' => $question->image_url,
                'text' => $question->text,
                'options' => collect($question->options)->map(fn (array $option) => ['key' => $option['key'], 'text' => $option['text']])->all(),
            ])->all(),
            'answers' => (object) $attempt->answers,
            'flagged' => $attempt->flagged,
            'reveals' => (object) collect($attempt->revealed)
                ->filter(fn (string $id) => $byId->has($id))
                ->mapWithKeys(fn (string $id) => [$id => $this->reveal($attempt, $byId->get($id), $user, $config)])
                ->all(),
            'durationSec' => $attempt->duration_sec,
            'remainingSec' => $remaining === null ? null : (int) round($remaining),
            'usedSec' => (int) round($attempt->usedSeconds($now)),
            'endsAt' => $attempt->status === AttemptStatus::InProgress && $remaining !== null
                ? $now->copy()->addMilliseconds((int) ($remaining * 1000))->toIso8601ZuluString('millisecond')
                : null,
            'serverTime' => $now->toIso8601ZuluString('millisecond'),
            'wasPaused' => $attempt->was_paused,
            'timings' => (object) ($attempt->timings ?? []),
            'bookmarks' => $user->bookmarks()->whereIn('question_id', $attempt->question_ids)->pluck('question_id')->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function reveal(Attempt $attempt, Question $question, User $user, ?ScoringConfig $config = null): array
    {
        $config ??= $this->configFor($attempt);
        $allowed = $this->explanationGate($user)($question->id);
        $userKey = $attempt->answers[$question->id] ?? null;

        return [
            'questionId' => $question->id,
            'correctKey' => $question->bestKey(),
            'scores' => $question->scoreMap(),
            'userKey' => $userKey,
            'isCorrect' => $this->engine->isBest($question, $userKey, $config),
            'explanation' => $allowed ? $question->explanation : '',
            'reference' => $allowed ? $question->reference : '',
            'optionExplanations' => $allowed ? $question->option_explanations : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function result(Attempt $attempt): array
    {
        $config = $this->configFor($attempt);
        $isTryout = $attempt->kind->isTryout();

        $previous = Attempt::query()
            ->whereBelongsTo($attempt->user)
            ->where('status', AttemptStatus::Submitted)
            ->whereKeyNot($attempt->id)
            ->where('finished_at', '<', $attempt->finished_at)
            ->when($isTryout, fn ($query) => $query->where('kind', '!=', 'latihan'), fn ($query) => $query->where('kind', 'latihan'))
            ->orderByDesc('finished_at')
            ->limit(5)
            ->get(['id', 'total', 'max_total', 'finished_at'])
            ->map(fn (Attempt $previous) => [
                'attemptId' => $previous->id,
                'total' => $previous->total,
                'maxTotal' => $previous->max_total,
                'finishedAt' => $previous->finished_at->toIso8601ZuluString(),
            ])->all();

        $questions = $this->attempts->questionsFor($attempt);
        $weak = $questions
            ->groupBy(fn (Question $question) => $question->category->value.'|'.$question->subcategory)
            ->map(function (Collection $group) use ($attempt, $config) {
                $first = $group->first();

                return [
                    'category' => $first->category->value,
                    'subcategory' => $first->subcategory,
                    'wrong' => $group->reject(fn (Question $question) => $this->engine->isBest($question, $attempt->answers[$question->id] ?? null, $config))->count(),
                    'total' => $group->count(),
                ];
            })
            ->filter(fn (array $item) => $item['wrong'] > 0)
            ->sort(fn (array $a, array $b) => [$b['wrong'] / $b['total'], $b['wrong']] <=> [$a['wrong'] / $a['total'], $a['wrong']])
            ->take(4)
            ->values()
            ->all();

        return [
            'attemptId' => $attempt->id,
            'title' => $attempt->title,
            'kind' => $attempt->kind->value,
            'mode' => $attempt->mode->value,
            'finishedAt' => $attempt->finished_at->toIso8601ZuluString(),
            'endReason' => $attempt->end_reason->value,
            'wasPaused' => $attempt->was_paused,
            'rankingEligible' => $attempt->ranking_eligible,
            'result' => $this->resultPayload($attempt->result),
            'config' => ['label' => $config->label, 'passing' => $config->passing, 'composition' => $config->composition],
            'previous' => $previous,
            'weakSubcategories' => $weak,
            ...$this->percentile($attempt),
            'reviewBankAdded' => UserQuestionProgress::query()->where('user_id', $attempt->user_id)->where('review_status', 'aktif')->where('last_attempt_id', $attempt->id)->count(),
            'timing' => $this->timing->summary($attempt, $questions, $config),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function review(Attempt $attempt, User $user): array
    {
        $config = $this->configFor($attempt);
        $gate = $this->explanationGate($user);
        $bookmarks = $user->bookmarks()->whereIn('question_id', $attempt->question_ids)->pluck('question_id')->flip();
        $stats = QuestionStat::query()->whereIn('question_id', $attempt->question_ids)->where('answered', '>=', QuestionStat::MIN_ANSWERED)->get()->keyBy('question_id');

        return $this->attempts->questionsFor($attempt)->values()->map(function (Question $question, int $index) use ($attempt, $config, $gate, $bookmarks, $stats) {
            $userKey = $attempt->answers[$question->id] ?? null;
            $allowed = $gate($question->id);
            $timing = $attempt->timings[$question->id] ?? null;
            $stat = $stats->get($question->id);

            return [
                'no' => $index + 1,
                'id' => $question->id,
                'category' => $question->category->value,
                'subcategory' => $question->subcategory,
                'level' => $question->level,
                'text' => $question->text,
                'options' => $question->options,
                'correctKey' => $question->bestKey(),
                'userKey' => $userKey,
                'status' => $userKey === null ? 'kosong' : ($this->engine->isBest($question, $userKey, $config) ? 'benar' : 'salah'),
                'points' => $this->engine->pointsFor($question, $userKey, $config),
                'explanation' => $allowed ? $question->explanation : null,
                'reference' => $allowed ? $question->reference : null,
                'imageUrl' => $question->image_url,
                'optionExplanations' => $allowed ? $question->option_explanations : null,
                // Kunci diubah admin setelah attempt dimulai: skor lama tidak dihitung ulang (PRD F1 aturan 8).
                'keyUpdatedAt' => $question->key_updated_at?->gt($attempt->created_at) ? $question->key_updated_at->toIso8601ZuluString() : null,
                'bookmarked' => $bookmarks->has($question->id),
                'timeSpentSec' => $timing['sec'] ?? null,
                'visits' => $timing['visits'] ?? null,
                'answerChanges' => $timing['changes'] ?? null,
                'peerMedianSec' => $stat?->median_sec,
                'peerCorrectPct' => $stat?->pct_correct,
            ];
        })->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function historyItem(Attempt $attempt): array
    {
        return [
            'attemptId' => $attempt->id,
            'title' => $attempt->title,
            'kind' => $attempt->kind->value,
            'mode' => $attempt->mode->value,
            'status' => $attempt->status->value,
            'startedAt' => $attempt->created_at->toIso8601ZuluString(),
            'finishedAt' => $attempt->finished_at?->toIso8601ZuluString(),
            'total' => $attempt->total,
            'maxTotal' => $attempt->max_total,
            'passed' => $attempt->result['passed'] ?? null,
            'wasPaused' => $attempt->was_paused,
        ];
    }

    /**
     * Persentil terhadap Simulasi CAT peserta lain yang layak ranking (skala 550).
     */
    /**
     * @return array{percentile: int|null, percentileSample: int|null}
     */
    private function percentile(Attempt $attempt): array
    {
        $none = ['percentile' => null, 'percentileSample' => null];
        if (count($attempt->result['perCat'] ?? []) < 2) {
            return $none;
        }

        $peers = Attempt::query()
            ->where('ranking_eligible', true)
            ->where('user_id', '!=', $attempt->user_id)
            ->where('max_total', '>', 0)
            ->get(['total', 'max_total'])
            ->map(fn (Attempt $peer) => $peer->total / $peer->max_total);

        if ($peers->count() < (int) config('gogoglory.percentile_min_samples')) {
            return $none;
        }

        $mine = $attempt->total / max(1, $attempt->max_total);

        return [
            'percentile' => (int) round($peers->filter(fn (float $ratio) => $ratio < $mine)->count() / $peers->count() * 100),
            'percentileSample' => $peers->count(),
        ];
    }

    /**
     * Akun free: pembahasan untuk N soal berbeda per hari (WIB). Soal yang pernah dibuka tetap terbuka,
     * sehingga kuota tidak bisa diakali dengan mengulang latihan acak.
     *
     * @return Closure(string): bool
     */
    private function explanationGate(User $user): Closure
    {
        if ($user->isPremium()) {
            return fn (string $questionId): bool => true;
        }

        $today = now(config('gogoglory.timezone'))->toDateString();
        $quota = (int) config('gogoglory.free_explanations');
        $unlocked = ExplanationUnlock::query()->where('user_id', $user->id)->pluck('question_id')->flip();
        $usedToday = ExplanationUnlock::query()->where('user_id', $user->id)->whereDate('unlocked_on', $today)->count();

        return function (string $questionId) use ($user, $today, $quota, &$unlocked, &$usedToday): bool {
            if ($unlocked->has($questionId)) {
                return true;
            }
            if ($usedToday >= $quota) {
                return false;
            }

            ExplanationUnlock::query()->firstOrCreate(['user_id' => $user->id, 'question_id' => $questionId], ['unlocked_on' => $today]);
            $unlocked->put($questionId, true);
            $usedToday++;

            return true;
        };
    }

    private function configFor(Attempt $attempt): ScoringConfig
    {
        return $attempt->relationLoaded('scoringConfig') && $attempt->scoringConfig
            ? $attempt->scoringConfig
            : ScoringConfig::query()->findOrFail($attempt->scoring_config_id);
    }

    /**
     * @param  array<string, mixed>|null  $result
     * @return array<string, mixed>|null
     */
    private function resultPayload(?array $result): ?array
    {
        if ($result === null) {
            return null;
        }
        $result['perCat'] = (object) ($result['perCat'] ?? []);

        return $result;
    }
}
