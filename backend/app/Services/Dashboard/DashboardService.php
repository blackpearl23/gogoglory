<?php

namespace App\Services\Dashboard;

use App\Enums\AttemptStatus;
use App\Enums\QuestionCategory;
use App\Models\Announcement;
use App\Models\Attempt;
use App\Models\Question;
use App\Models\ScoringConfig;
use App\Models\User;
use App\Models\UserQuestionProgress;
use App\Services\Exam\TimingService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Ringkasan dashboard peserta + rekomendasi berbasis aturan (PRD 8.6).
 */
class DashboardService
{
    public function __construct(private readonly TimingService $timing) {}

    private const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    /**
     * @return array<string, mixed>
     */
    public function summary(User $user): array
    {
        // Batas hari mengikuti zona waktu bisnis (WIB), bukan UTC.
        $now = now(config('gogoglory.timezone'));
        $done = $user->attempts()
            ->where('status', AttemptStatus::Submitted)
            ->whereNotNull('result')
            ->orderBy('finished_at')
            ->get();

        $perCat = $this->aggregateByCategory($done);
        $correct = array_sum(array_column($perCat, 'correct'));
        $count = array_sum(array_column($perCat, 'count'));
        $perCatAvgPct = array_map(fn (array $c) => $this->percent($c['score'], $c['max']), $perCat);

        $withData = array_filter($perCat, fn (array $c) => $c['count'] > 0);
        uasort($withData, fn (array $a, array $b) => ($a['correct'] / $a['count']) <=> ($b['correct'] / $b['count']));
        $weakest = array_key_first($withData);

        $weekly = collect(range(6, 0))->map(function (int $daysAgo) use ($now, $done) {
            $day = $now->copy()->subDays($daysAgo);

            return [
                'day' => self::DAY_LABELS[$day->dayOfWeek],
                'count' => $done->filter(fn (Attempt $a) => $a->finished_at->copy()->tz($day->tz)->isSameDay($day))->sum(fn (Attempt $a) => count($a->answers)),
            ];
        })->values();

        $config = ScoringConfig::active();
        $reviewBank = $this->reviewBank($user);
        $pacingTrend = $this->pacingTrend($done);
        $extra = $this->bankAndPaceRecommendations($reviewBank, $pacingTrend, $config);

        $lastTryout = $done->reverse()->first(fn (Attempt $a) => $a->kind->isTryout());
        $active = $user->attempts()
            ->where('status', '!=', AttemptStatus::Submitted)
            ->orderByDesc('last_activity_at')
            ->first();

        return [
            'practiceCount' => $done->count(),
            'avgScorePct' => $done->isEmpty() ? 0 : (int) round($done->avg(fn (Attempt $a) => $a->total / max(1, $a->max_total)) * 100),
            'correctPct' => $this->percent($correct, $count),
            'weakest' => $weakest ? ['category' => $weakest, 'correctPct' => $this->percent($perCat[$weakest]['correct'], $perCat[$weakest]['count'])] : null,
            'perCatAvgPct' => $perCatAvgPct,
            'weekly' => $weekly->all(),
            'todayCount' => $weekly->last()['count'],
            'dailyTarget' => $user->daily_target,
            'streakDays' => $this->streak($done, $now),
            'recommendations' => array_slice([...$extra, ...$this->recommendations($user, $done, $perCat, $perCatAvgPct, $withData, $now)], 0, 3),
            'reviewBank' => $reviewBank,
            'pacingTrend' => $pacingTrend,
            'idealSec' => $config->idealSecondsPerQuestion(),
            'lastTryout' => $lastTryout ? [
                'attemptId' => $lastTryout->id,
                'title' => $lastTryout->title,
                'total' => $lastTryout->total,
                'maxTotal' => $lastTryout->max_total,
                'passed' => (bool) ($lastTryout->result['passed'] ?? false),
                'finishedAt' => $lastTryout->finished_at->toIso8601ZuluString(),
            ] : null,
            'activeAttempt' => $active ? [
                'attemptId' => $active->id,
                'title' => $active->title,
                'kind' => $active->kind->value,
                'status' => $active->status->value,
            ] : null,
            'announcements' => Announcement::query()->where('is_active', true)->latest()->get()->map->toContract()->all(),
        ];
    }

    /**
     * Soal aktif di Bank Kesalahan per komponen (hanya soal yang masih tayang).
     *
     * @return array<string, int>
     */
    private function reviewBank(User $user): array
    {
        $counts = UserQuestionProgress::query()
            ->where('user_id', $user->id)
            ->where('review_status', 'aktif')
            ->whereIn('question_id', Question::query()->live()->select('id'))
            ->selectRaw('category, count(*) as n')
            ->groupBy('category')
            ->pluck('n', 'category');

        return collect(QuestionCategory::values())->mapWithKeys(fn (string $c) => [$c => (int) ($counts[$c] ?? 0)])->all();
    }

    /**
     * Rata-rata detik per soal per komponen pada 10 tryout terakhir yang punya data waktu (lama → baru).
     *
     * @param  Collection<int, Attempt>  $done
     * @return list<array<string, mixed>>
     */
    private function pacingTrend(Collection $done): array
    {
        $recent = $done->filter(fn (Attempt $a) => $a->kind->isTryout() && ! empty($a->timings))->take(-10)->values();
        $categoryById = Question::query()->whereIn('id', $recent->pluck('question_ids')->flatten()->unique())->pluck('category', 'id')
            ->map(fn ($c) => $c instanceof QuestionCategory ? $c->value : (string) $c)->all();

        return $recent->map(fn (Attempt $a) => [
            'attemptId' => $a->id,
            'finishedAt' => $a->finished_at->toIso8601ZuluString(),
            'perCat' => (object) $this->timing->averageByCategory($a, $categoryById),
        ])->all();
    }

    /**
     * @param  array<string, int>  $reviewBank
     * @param  list<array<string, mixed>>  $pacingTrend
     * @return list<array<string, mixed>>
     */
    private function bankAndPaceRecommendations(array $reviewBank, array $pacingTrend, ScoringConfig $config): array
    {
        $recs = [];
        $limit = $config->pace_slow_factor * $config->idealSecondsPerQuestion();
        $lastTwo = array_slice($pacingTrend, -2);
        if (count($lastTwo) === 2) {
            foreach (QuestionCategory::values() as $category) {
                if (collect($lastTwo)->every(fn (array $p) => (((array) $p['perCat'])[$category] ?? 0) > $limit)) {
                    $max = intdiv((int) round($limit), 60).':'.str_pad((string) ((int) round($limit) % 60), 2, '0', STR_PAD_LEFT);
                    $recs[] = $this->rec('pace', 'warn', "Latih kecepatan {$category}", "Dua tryout terakhir, rata-rata {$category}-mu di atas {$max}/soal. Coba latihan 10 soal dengan timer 9 menit.", "Latihan {$category}", "/latihan/kategori/{$category}");
                    break;
                }
            }
        }

        arsort($reviewBank);
        $category = array_key_first($reviewBank);
        if ($category !== null && $reviewBank[$category] >= 10) {
            array_unshift($recs, $this->rec('bank', 'info', "Kamu punya {$reviewBank[$category]} soal {$category} yang perlu diulang", 'Ulangi soal yang pernah salah sampai dikuasai (2 kali benar berturut-turut).', 'Ulang soal', '/ulang'));
        }

        return $recs;
    }

    /**
     * @param  Collection<int, Attempt>  $done
     * @return array<string, array{score: int, max: int, correct: int, count: int}>
     */
    private function aggregateByCategory(Collection $done): array
    {
        $perCat = array_fill_keys(QuestionCategory::values(), ['score' => 0, 'max' => 0, 'correct' => 0, 'count' => 0]);

        foreach ($done as $attempt) {
            foreach ($attempt->result['perCat'] ?? [] as $category => $result) {
                foreach (['score', 'max', 'correct', 'count'] as $field) {
                    $perCat[$category][$field] += $result[$field];
                }
            }
        }

        return $perCat;
    }

    /**
     * @param  Collection<int, Attempt>  $done
     */
    private function streak(Collection $done, Carbon $now): int
    {
        $days = $done->map(fn (Attempt $a) => $a->finished_at->copy()->tz($now->tz)->toDateString())->unique()->flip();
        $cursor = $days->has($now->toDateString()) ? $now->copy() : $now->copy()->subDay();
        $streak = 0;

        while ($days->has($cursor->toDateString())) {
            $streak++;
            $cursor->subDay();
        }

        return $streak;
    }

    /**
     * @param  Collection<int, Attempt>  $done
     * @param  array<string, array{score: int, max: int, correct: int, count: int}>  $perCat
     * @param  array<string, int>  $perCatAvgPct
     * @param  array<string, array{score: int, max: int, correct: int, count: int}>  $withData
     * @return list<array<string, mixed>>
     */
    private function recommendations(User $user, Collection $done, array $perCat, array $perCatAvgPct, array $withData, Carbon $now): array
    {
        if ($done->isEmpty()) {
            return [$this->rec('start', 'info', 'Mulai dari tryout mini', 'Kerjakan 15 soal campuran untuk memetakan kemampuan awalmu.', 'Mulai tryout mini', '/tryout')];
        }

        $recs = [];
        $idleDays = (int) $done->last()->finished_at->diffInDays($now);
        if ($idleDays >= 2) {
            $recs[] = $this->rec('idle', 'warn', "Sudah {$idleDays} hari tidak latihan", "Kejar targetmu: {$user->daily_target} soal hari ini. Konsistensi lebih penting daripada maraton.", 'Latihan 10 soal cepat', '/latihan?cepat=1');
        }

        $errorRate = fn (string $category) => 1 - $perCat[$category]['correct'] / $perCat[$category]['count'];
        $worst = collect(array_keys($withData))->sortByDesc($errorRate)->first();
        if ($worst && $worst !== QuestionCategory::Tkp->value) {
            $pct = (int) round($errorRate($worst) * 100);
            $recs[] = $this->rec('worst', 'warn', "Kesalahan {$worst} paling tinggi", "{$pct}% jawaban {$worst} masih salah atau kosong. Ulangi materi inti lalu latihan per kategori.", "Latihan {$worst}", "/latihan?kategori={$worst}");
        }

        $config = ScoringConfig::active();
        $tkpTarget = (int) round($config->passing['TKP'] / max(1, $config->composition['TKP'] * $config->tkp_max) * 100);
        if ($perCat['TKP']['count'] > 0 && $perCatAvgPct['TKP'] < $tkpTarget) {
            $recs[] = $this->rec('tkp', 'warn', 'Nilai TKP di bawah ambang batas', "Rata-rata TKP-mu {$perCatAvgPct['TKP']}%, padahal ambang batas setara {$tkpTarget}%. Pelajari ciri jawaban bernilai 5.", 'Baca strategi TKP', '/materi/enam-aspek-tkp');
        }

        $ratios = $done->map(fn (Attempt $a) => $a->total / max(1, $a->max_total))->values();
        if ($ratios->count() >= 4) {
            $half = intdiv($ratios->count(), 2);
            $diff = (int) round(($ratios->slice($half)->avg() - $ratios->take($half)->avg()) * 100);
            if ($diff > 3) {
                $recs[] = $this->rec('up', 'good', "Skormu naik {$diff} poin persen", 'Pertahankan ritme. Coba simulasi CAT untuk menguji daya tahan.', 'Simulasi CAT', '/tryout');
            } elseif ($diff >= -3) {
                $recs[] = $this->rec('flat', 'info', 'Skormu cenderung stagnan', 'Ulangi materi bagian terlemah, lalu kerjakan ulang paket yang sudah selesai.', 'Buka materi', '/materi');
            }
        }

        return $recs;
    }

    /**
     * @return array<string, mixed>
     */
    private function rec(string $id, string $tone, string $title, string $body, string $label, string $to): array
    {
        return ['id' => $id, 'tone' => $tone, 'title' => $title, 'body' => $body, 'action' => ['label' => $label, 'to' => $to]];
    }

    private function percent(int|float $part, int|float $whole): int
    {
        return $whole > 0 ? (int) round($part / $whole * 100) : 0;
    }
}
