<?php

namespace App\Services\Exam;

use App\Enums\AttemptKind;
use App\Enums\AttemptMode;
use App\Enums\AttemptStatus;
use App\Enums\EndReason;
use App\Enums\QuestionCategory;
use App\Enums\QuestionType;
use App\Exceptions\ApiException;
use App\Models\AnalyticsEvent;
use App\Models\Attempt;
use App\Models\Package;
use App\Models\Question;
use App\Models\QuestionSubcategory;
use App\Models\ScoringConfig;
use App\Models\User;
use App\Models\UserQuestionProgress;
use App\Services\Scoring\ScoringEngine;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Siklus hidup attempt:
 *   in_progress ⇄ paused → submitted
 *        └─ waktu habis / jeda > batas sesi → submitted otomatis
 *
 * Waktu bersifat otoritatif di server: active_sec + (now − run_started_at).
 */
class AttemptService
{
    public function __construct(
        private readonly ScoringEngine $engine,
        private readonly ReviewBankService $bank,
        private readonly TimingService $timing,
    ) {}

    /**
     * @param  array{source: string, mode: string, packageId?: string|null, category?: string|null, level?: string|null, count?: int|null, durationMin?: int|null, asTryout?: bool|null, subcategoryId?: string|null, includeEmpty?: bool|null}  $input
     */
    public function start(User $user, array $input): Attempt
    {
        $mode = AttemptMode::from($input['mode']);

        return match ($input['source']) {
            'package' => $this->startFromPackage($user, (string) $input['packageId'], $mode),
            'cat' => $this->startCatSimulation($user, $mode),
            'review-bank', 'bookmarks' => $this->startReview($user, $input, $mode),
            default => $this->startCustom($user, $input, $mode),
        };
    }

    private function startFromPackage(User $user, string $packageId, AttemptMode $mode): Attempt
    {
        $package = Package::query()->active()->find($packageId) ?? throw ApiException::notFound('Paket tidak ditemukan.');

        if ($package->isLockedFor($user)) {
            throw new ApiException(402, 'PREMIUM_REQUIRED', 'Paket ini khusus Premium.');
        }

        return Cache::lock("attempt-start:{$user->id}:{$package->id}", 10)->block(5, function () use ($user, $package, $mode) {
            // Aturan PRD: paket hanya bisa diulang setelah attempt sebelumnya selesai.
            $running = $user->attempts()
                ->where('package_id', $package->id)
                ->where('status', '!=', AttemptStatus::Submitted)
                ->first();

            if ($running && ! $this->expireIfDue($running)) {
                throw ApiException::conflict('ATTEMPT_IN_PROGRESS', 'Paket ini masih kamu kerjakan. Selesaikan dulu sebelum mengulang.', ['attemptId' => $running->id]);
            }

            $liveIds = Question::query()->live()->whereIn('id', $package->question_ids)->pluck('id')->all();
            $questionIds = array_values(array_intersect($package->question_ids, $liveIds));

            if ($questionIds === []) {
                throw ApiException::validation('Paket ini belum memiliki soal yang tayang.');
            }

            return $this->create($user, [
                'kind' => $package->kind === 'tryout' ? AttemptKind::Tryout : AttemptKind::Latihan,
                'mode' => $mode,
                'title' => $package->name,
                'package_id' => $package->id,
                'question_ids' => $questionIds,
                'duration_sec' => $package->duration_min ? $package->duration_min * 60 : null,
            ]);
        });
    }

    private function startCatSimulation(User $user, AttemptMode $mode): Attempt
    {
        $config = ScoringConfig::active();
        $questionIds = [];

        foreach (QuestionCategory::cases() as $category) {
            $questionIds = [...$questionIds, ...Question::query()
                ->live()
                ->ofType(QuestionType::Tryout)
                ->accessibleTo($user)
                ->where('category', $category)
                ->inRandomOrder()
                ->limit((int) ($config->composition[$category->value] ?? 0))
                ->pluck('id')
                ->all()];
        }

        if ($questionIds === []) {
            throw new ApiException(422, 'EMPTY_POOL', 'Bank soal belum tersedia.');
        }

        // Bila bank soal belum mencukupi komposisi resmi, durasi diskalakan proporsional.
        $durationSec = (int) round($config->duration_min * 60 * count($questionIds) / max(1, $config->totalQuestions()));

        return $this->create($user, [
            'kind' => AttemptKind::TryoutCat,
            'mode' => $mode,
            'title' => "Simulasi CAT · {$config->label}",
            'question_ids' => $questionIds,
            'duration_sec' => $durationSec,
        ], $config);
    }

    /**
     * Latihan bebas, tryout bebas, atau latihan per subkategori (semua soal subkategori tsb.).
     * Latihan memakai bank soal jenis Latihan; tryout bebas memakai jenis Tryout.
     *
     * @param  array{category?: string|null, level?: string|null, count?: int|null, durationMin?: int|null, asTryout?: bool|null, subcategoryId?: string|null}  $input
     */
    private function startCustom(User $user, array $input, AttemptMode $mode): Attempt
    {
        $asTryout = (bool) ($input['asTryout'] ?? false);
        $subcategory = null;
        if (! empty($input['subcategoryId'])) {
            $subcategory = QuestionSubcategory::query()->find($input['subcategoryId']) ?? throw ApiException::notFound('Subkategori tidak ditemukan.');
        }
        $category = $subcategory?->category->value ?? $input['category'] ?? 'Campuran';
        $level = $input['level'] ?? 'Semua';

        $pool = Question::query()
            ->live()
            ->ofType($asTryout ? QuestionType::Tryout : QuestionType::Latihan)
            ->accessibleTo($user)
            ->when($category !== 'Campuran', fn ($query) => $query->where('category', $category))
            ->when($subcategory, fn ($query) => $query->where('subcategory_id', $subcategory->id))
            ->when($level !== 'Semua', fn ($query) => $query->where('level', $level))
            ->inRandomOrder()
            ->when(! $subcategory, fn ($query) => $query->limit(max(1, (int) ($input['count'] ?? 10))))
            ->get(['id', 'category']);

        if ($pool->isEmpty()) {
            throw new ApiException(422, 'EMPTY_POOL', 'Tidak ada soal yang cocok dengan filter ini.');
        }

        // Urutkan per komponen agar mirip CAT.
        $order = array_flip(QuestionCategory::values());
        $questionIds = $pool->sortBy(fn (Question $question) => $order[$question->category->value])->pluck('id')->values()->all();
        $count = count($questionIds);

        return $this->create($user, [
            'kind' => $asTryout ? AttemptKind::TryoutBebas : AttemptKind::Latihan,
            'mode' => $mode,
            'title' => match (true) {
                $asTryout => "Tryout Bebas · {$count} soal",
                $subcategory !== null => "Latihan {$category} · {$subcategory->name}",
                default => 'Latihan Bebas · '.$category.($level !== 'Semua' ? " · {$level}" : ''),
            },
            'question_ids' => $questionIds,
            'duration_sec' => ! empty($input['durationMin']) ? (int) $input['durationMin'] * 60 : null,
        ]);
    }

    /**
     * Latihan ulang (PRD F2) dari Bank Kesalahan (soal aktif, diprioritaskan yang paling sering salah)
     * atau dari bookmark. Tidak dihitung untuk persentil; tercatat sebagai "latihan-ulang".
     *
     * @param  array<string, mixed>  $input
     */
    private function startReview(User $user, array $input, AttemptMode $mode): Attempt
    {
        $fromBank = $input['source'] === 'review-bank';
        $category = $input['category'] ?? 'Campuran';
        $count = min(50, max(1, (int) ($input['count'] ?? 10)));
        $subcategoryId = $input['subcategoryId'] ?? null;

        $live = Question::query()->live()->accessibleTo($user)
            ->when($category !== 'Campuran', fn ($query) => $query->where('category', $category))
            ->when($subcategoryId, fn ($query) => $query->where('subcategory_id', $subcategoryId));

        if ($fromBank) {
            $ids = UserQuestionProgress::query()
                ->where('user_id', $user->id)
                ->where('review_status', 'aktif')
                ->when(($input['includeEmpty'] ?? true) === false, fn ($query) => $query->where('last_reason', '!=', 'kosong'))
                ->whereIn('question_id', (clone $live)->select('id'))
                ->inRandomOrder()
                ->get(['question_id', 'wrong_count'])
                ->sortByDesc('wrong_count')
                ->take($count)
                ->pluck('question_id');
            if ($ids->isEmpty()) {
                throw new ApiException(422, 'EMPTY_POOL', 'Bank Kesalahan untuk pilihan ini kosong. Mantap!');
            }
        } else {
            $ids = $user->bookmarks()->whereIn('question_id', (clone $live)->select('id'))->inRandomOrder()->limit($count)->pluck('question_id');
            if ($ids->isEmpty()) {
                throw new ApiException(422, 'EMPTY_POOL', 'Belum ada soal tersimpan untuk pilihan ini.');
            }
        }

        $order = array_flip(QuestionCategory::values());
        $questionIds = Question::query()->whereIn('id', $ids)->get(['id', 'category'])
            ->sortBy(fn (Question $question) => $order[$question->category->value])->pluck('id')->values()->all();
        $n = count($questionIds);

        $attempt = $this->create($user, [
            'kind' => AttemptKind::LatihanUlang,
            'mode' => $mode,
            'title' => ($fromBank ? 'Ulang Bank Kesalahan' : 'Ulang soal tersimpan')." · {$category} · {$n} soal",
            'question_ids' => $questionIds,
            'duration_sec' => ! empty($input['durationMin']) ? (int) $input['durationMin'] * 60 : null,
        ]);
        if ($fromBank) {
            AnalyticsEvent::record('review_bank_started', $user->id, ['category' => $category, 'count' => $n]);
        }

        return $attempt;
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function create(User $user, array $attributes, ?ScoringConfig $config = null): Attempt
    {
        $now = now();
        AnalyticsEvent::record('attempt_started', $user->id, ['kind' => $attributes['kind']->value, 'mode' => $attributes['mode']->value]);

        return $user->attempts()->create([
            ...$attributes,
            'scoring_config_id' => ($config ?? ScoringConfig::active())->id,
            'question_snapshot' => $this->snapshotOf($attributes['question_ids']),
            'answers' => [],
            'flagged' => [],
            'revealed' => [],
            'status' => AttemptStatus::InProgress,
            'active_sec' => 0,
            'run_started_at' => $now,
            'was_paused' => false,
            'last_activity_at' => $now,
        ]);
    }

    /**
     * Jalankan mutasi pada attempt dengan row lock (autosave & submit tidak saling menimpa).
     *
     * @template T
     *
     * @param  Closure(Attempt): T  $callback
     * @return T
     */
    public function mutate(Attempt $attempt, Closure $callback): mixed
    {
        // Fase 1: aturan waktu di-commit tersendiri, agar penutupan attempt (timeout / jeda kedaluwarsa)
        // tidak ikut ter-rollback ketika fase 2 melempar ATTEMPT_ENDED.
        DB::transaction(function () use ($attempt) {
            $locked = Attempt::query()->lockForUpdate()->findOrFail($attempt->id);
            $this->expireIfDue($locked);
            $attempt->setRawAttributes($locked->getAttributes(), true);
        });

        return DB::transaction(function () use ($attempt, $callback) {
            $locked = Attempt::query()->lockForUpdate()->findOrFail($attempt->id);
            $result = $callback($locked);
            $attempt->setRawAttributes($locked->getAttributes(), true);

            return $result;
        });
    }

    /**
     * @param  array<string, string|null>|null  $answers
     * @param  list<string>|null  $flagged
     */
    public function saveAnswers(Attempt $attempt, ?array $answers, ?array $flagged, ?array $timings = null): Attempt
    {
        return $this->mutate($attempt, function (Attempt $locked) use ($answers, $flagged, $timings) {
            $this->assertRunning($locked);
            $this->merge($locked, $answers, $flagged);
            $this->timing->merge($locked, $timings, $locked->usedSeconds());
            $locked->save();

            return $locked;
        });
    }

    /**
     * @param  array<string, mixed>|null  $timings
     */
    public function check(Attempt $attempt, string $questionId, ?string $answer, ?array $timings = null): Attempt
    {
        return $this->mutate($attempt, function (Attempt $locked) use ($questionId, $answer, $timings) {
            $this->assertRunning($locked);

            if ($locked->mode !== AttemptMode::Belajar) {
                throw new ApiException(403, 'FORBIDDEN', 'Cek pembahasan hanya tersedia di mode belajar.');
            }
            if (! in_array($questionId, $locked->question_ids, true)) {
                throw ApiException::notFound('Soal tidak ada di attempt ini.');
            }
            if ($answer) {
                $this->merge($locked, [$questionId => $answer], null);
            }
            if (empty($locked->answers[$questionId])) {
                throw ApiException::validation('Pilih jawaban terlebih dahulu.');
            }
            $this->timing->merge($locked, $timings, $locked->usedSeconds());
            if (! in_array($questionId, $locked->revealed, true)) {
                $locked->revealed = [...$locked->revealed, $questionId];
                // Mode belajar: soal yang dicek langsung masuk perhitungan Bank Kesalahan.
                $question = $this->questionsFor($locked)->firstWhere('id', $questionId);
                $config = ScoringConfig::query()->findOrFail($locked->scoring_config_id);
                if ($question) {
                    $this->bank->record($locked->user_id, $locked->id, $question, $locked->answers[$questionId] ?? null, (int) $config->tkp_review_threshold);
                }
            }
            $locked->save();

            return $locked;
        });
    }

    /**
     * @param  array<string, string|null>|null  $answers
     * @param  list<string>|null  $flagged
     */
    public function pause(Attempt $attempt, ?array $answers, ?array $flagged, ?array $timings = null): Attempt
    {
        return $this->mutate($attempt, function (Attempt $locked) use ($answers, $flagged, $timings) {
            $this->assertRunning($locked);
            $this->merge($locked, $answers, $flagged);
            $this->timing->merge($locked, $timings, $locked->usedSeconds());
            $now = now();
            $locked->active_sec = (int) round($locked->usedSeconds($now));
            $locked->run_started_at = null;
            $locked->status = AttemptStatus::Paused;
            $locked->paused_at = $now;
            $locked->was_paused = true;
            $locked->save();

            return $locked;
        });
    }

    public function resume(Attempt $attempt): Attempt
    {
        return $this->mutate($attempt, function (Attempt $locked) {
            if ($locked->isSubmitted()) {
                throw ApiException::conflict('ATTEMPT_ENDED', 'Attempt sudah berakhir.', ['attemptId' => $locked->id]);
            }
            if ($locked->status === AttemptStatus::Paused) {
                $now = now();
                $locked->status = AttemptStatus::InProgress;
                $locked->run_started_at = $now;
                $locked->paused_at = null;
                $locked->last_activity_at = $now;
                $locked->save();
            }

            return $locked;
        });
    }

    /**
     * @param  array<string, string|null>|null  $answers
     * @param  list<string>|null  $flagged
     */
    public function submit(Attempt $attempt, ?array $answers, ?array $flagged, ?array $timings = null): Attempt
    {
        return $this->mutate($attempt, function (Attempt $locked) use ($answers, $flagged, $timings) {
            if (! $locked->isSubmitted()) {
                $this->merge($locked, $answers, $flagged);
                $this->timing->merge($locked, $timings, $locked->usedSeconds());
                $this->finalize($locked, EndReason::Submit);
            }

            return $locked;
        });
    }

    /**
     * Terapkan aturan waktu pada satu attempt. Mengembalikan true bila attempt diakhiri.
     */
    public function expireIfDue(Attempt $attempt, ?Carbon $now = null): bool
    {
        $now ??= now();

        if ($attempt->status === AttemptStatus::InProgress && $attempt->duration_sec !== null && $attempt->remainingSeconds($now) <= 0) {
            $this->finalize($attempt, EndReason::Timeout, $now);

            return true;
        }

        $pauseLimit = (int) config('gogoglory.pause_session_hours');
        if ($attempt->status === AttemptStatus::Paused && $attempt->paused_at && $attempt->paused_at->lt($now->copy()->subHours($pauseLimit))) {
            $this->finalize($attempt, EndReason::PauseExpired, $now);

            return true;
        }

        return false;
    }

    /**
     * Sapu semua attempt yang waktunya habis (dipanggil scheduler setiap menit).
     */
    public function sweepDue(): int
    {
        $expired = 0;
        $pauseCutoff = now()->subHours((int) config('gogoglory.pause_session_hours'));

        Attempt::query()
            ->where(fn ($query) => $query
                ->where(fn ($running) => $running->where('status', AttemptStatus::InProgress)->whereNotNull('duration_sec'))
                ->orWhere(fn ($paused) => $paused->where('status', AttemptStatus::Paused)->where('paused_at', '<', $pauseCutoff)))
            ->orderBy('id')
            ->chunkById(200, function (Collection $attempts) use (&$expired) {
                foreach ($attempts as $attempt) {
                    DB::transaction(function () use ($attempt, &$expired) {
                        $locked = Attempt::query()->lockForUpdate()->find($attempt->id);
                        if ($locked && $this->expireIfDue($locked)) {
                            $expired++;
                        }
                    });
                }
            });

        return $expired;
    }

    public function finalize(Attempt $attempt, EndReason $reason, ?Carbon $now = null): void
    {
        if ($attempt->isSubmitted()) {
            return;
        }

        $now ??= now();
        $used = $attempt->usedSeconds($now);
        $used = (int) round($attempt->duration_sec === null ? $used : min($attempt->duration_sec, $used));

        $config = ScoringConfig::query()->findOrFail($attempt->scoring_config_id);
        $questions = $this->questionsFor($attempt);
        $result = $this->engine->score($questions, $attempt->answers, $config, $used);
        if ($attempt->timings) {
            $attempt->timings = $this->timing->cap($attempt->timings, $attempt->duration_sec, $used);
        }

        $attempt->active_sec = $used;
        $attempt->run_started_at = null;
        $attempt->status = AttemptStatus::Submitted;
        $attempt->end_reason = $reason;
        $attempt->finished_at = $now;
        $attempt->result = $result;
        $attempt->total = $result['total'];
        $attempt->max_total = $result['maxTotal'];
        // Keputusan pemilik produk: hanya Simulasi CAT, mode ujian, tanpa jeda yang dihitung ranking.
        $attempt->ranking_eligible = $attempt->kind === AttemptKind::TryoutCat
            && $attempt->mode === AttemptMode::Ujian
            && ! $attempt->was_paused;
        $attempt->save();

        // Bank Kesalahan diperbarui dalam transaksi yang sama dengan submit (soal yang sudah dicek sudah dicatat).
        foreach ($questions as $question) {
            if (! in_array($question->id, $attempt->revealed, true)) {
                $this->bank->record($attempt->user_id, $attempt->id, $question, $attempt->answers[$question->id] ?? null, (int) $config->tkp_review_threshold, $now);
            }
        }
        AnalyticsEvent::record('attempt_submitted', $attempt->user_id, ['kind' => $attempt->kind->value, 'mode' => $attempt->mode->value]);
        $isFirst = ! Attempt::query()->where('user_id', $attempt->user_id)->whereKeyNot($attempt->id)->where('status', AttemptStatus::Submitted)->exists();
        if ($isFirst) {
            AnalyticsEvent::record('first_attempt_submitted', $attempt->user_id, ['kind' => $attempt->kind->value]);
        }
    }

    /**
     * Soal attempt sesuai urutan aslinya.
     *
     * @return Collection<int, Question>
     */
    public function questionsFor(Attempt $attempt): Collection
    {
        $byId = Question::query()->whereIn('id', $attempt->question_ids)->get()->keyBy('id');
        $snapshot = $attempt->question_snapshot ?? [];

        return collect($attempt->question_ids)
            ->map(function (string $id) use ($byId, $snapshot) {
                $question = $byId->get($id);
                // Pakai versi soal saat attempt dimulai (tidak disimpan ke DB).
                if ($question !== null && isset($snapshot[$id])) {
                    $question->forceFill(Arr::only($snapshot[$id], ['text', 'options', 'answer', 'image_url', 'option_explanations']));
                }

                return $question;
            })
            ->filter()
            ->values();
    }

    /**
     * @param  list<string>  $questionIds
     * @return array<string, array{text: string, options: list<array<string, mixed>>, answer: string|null, image_url: string|null, option_explanations: array<string, string>|null}>
     */
    private function snapshotOf(array $questionIds): array
    {
        return Question::query()->whereIn('id', $questionIds)->get(['id', 'text', 'options', 'answer', 'image_url', 'option_explanations'])
            ->mapWithKeys(fn (Question $question) => [$question->id => [
                'text' => $question->text,
                'options' => $question->options,
                'answer' => $question->answer,
                'image_url' => $question->image_url,
                'option_explanations' => $question->option_explanations,
            ]])->all();
    }

    private function assertRunning(Attempt $attempt): void
    {
        if ($attempt->isSubmitted()) {
            throw ApiException::conflict('ATTEMPT_ENDED', 'Waktu habis atau attempt sudah selesai.', ['attemptId' => $attempt->id]);
        }
        if ($attempt->status === AttemptStatus::Paused) {
            throw ApiException::conflict('ATTEMPT_PAUSED', 'Attempt sedang dijeda. Lanjutkan terlebih dulu.');
        }
        $attempt->last_activity_at = now();
    }

    /**
     * Upsert jawaban per soal (idempoten). Jawaban yang sudah dicek pembahasannya terkunci.
     *
     * @param  array<string, string|null>|null  $answers
     * @param  list<string>|null  $flagged
     */
    private function merge(Attempt $attempt, ?array $answers, ?array $flagged): void
    {
        if ($answers !== null) {
            $current = $attempt->answers;
            foreach ($answers as $questionId => $key) {
                if (! in_array($questionId, $attempt->question_ids, true) || in_array($questionId, $attempt->revealed, true)) {
                    continue;
                }
                if ($key !== null && $key !== '') {
                    $current[$questionId] = (string) $key;
                } else {
                    unset($current[$questionId]);
                }
            }
            $attempt->answers = $current;
        }

        if ($flagged !== null) {
            $attempt->flagged = array_values(array_intersect($flagged, $attempt->question_ids));
        }
    }
}
