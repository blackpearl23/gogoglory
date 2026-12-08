<?php

namespace Database\Seeders;

use App\Enums\AttemptKind;
use App\Enums\AttemptMode;
use App\Enums\AttemptStatus;
use App\Enums\EndReason;
use App\Enums\QuestionCategory;
use App\Enums\TransactionStatus;
use App\Enums\UserRole;
use App\Models\Question;
use App\Models\ScoringConfig;
use App\Models\User;
use App\Services\Scoring\ScoringEngine;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Data demo untuk pengembangan & uji coba (JANGAN dijalankan di produksi).
 * Akun: peserta@ / premium@ / penuh@gogoglory.id (demo123), admin@gogoglory.id (admin123).
 */
class DemoSeeder extends Seeder
{
    public function __construct(private readonly ScoringEngine $engine) {}

    public function run(): void
    {
        mt_srand(2026);
        $config = ScoringConfig::active();
        $questions = Question::query()->live()->get();

        $this->user('admin@gogoglory.id', 'Admin GoGoGlory', 'admin123', role: UserRole::Admin);
        $free = $this->user('peserta@gogoglory.id', 'Budi Santoso', 'demo123', devices: ['Android · Chrome']);
        $premium = $this->user('premium@gogoglory.id', 'Nadia Premium', 'demo123', premiumDays: 300, devices: ['iOS · Safari']);
        $this->user('penuh@gogoglory.id', 'Akun Tiga Perangkat', 'demo123', devices: ['Android · Chrome', 'Windows · Edge', 'iOS · Safari']);

        $this->history($free, $questions, $config, 0.62);
        $this->history($premium, $questions, $config, 0.74);
        $this->paidTransaction($premium, now()->subDays(65));

        // Peserta pembanding agar persentil & statistik admin terisi.
        $names = ['Rina', 'Agus', 'Siti', 'Dimas', 'Putri', 'Bayu', 'Nur', 'Fajar', 'Ayu', 'Rizky', 'Dewi', 'Andi', 'Lestari', 'Yoga', 'Intan', 'Hendra', 'Maya', 'Arif', 'Wulan', 'Teguh', 'Salsa', 'Ilham', 'Citra', 'Bagus'];
        $surnames = ['Pratama', 'Wijaya', 'Saputra', 'Hidayat', 'Nugroho', 'Kurniawan', 'Setiawan', 'Siregar'];
        foreach ($names as $i => $name) {
            $isPremium = mt_rand(0, 99) < 55;
            $joined = now()->subDays(mt_rand(0, 14));
            $peer = $this->user(Str::lower($name).($i + 10).'@mail.id', $name.' '.$surnames[$i % count($surnames)], Str::random(16), premiumDays: $isPremium ? 365 : null, devices: ['Android · Chrome'], joined: $joined);
            $this->catAttempt($peer, $questions, $config, 0.45 + mt_rand(0, 40) / 100, $joined->copy()->addHours(5));

            if ($isPremium) {
                $this->paidTransaction($peer, $joined->copy()->addHour());
            } elseif ($i % 4 === 0) {
                $this->transaction($peer, $joined->copy()->addHour(), TransactionStatus::AwaitingManualVerification, 'payment-proofs/demo/bukti-transfer.jpg');
            } elseif ($i % 4 === 1) {
                $this->transaction($peer, $joined->copy()->addHour(), TransactionStatus::Expired);
            }
        }
    }

    /**
     * @param  list<string>  $devices
     */
    private function user(string $email, string $name, string $password, UserRole $role = UserRole::User, ?int $premiumDays = null, array $devices = [], ?Carbon $joined = null): User
    {
        $user = User::query()->firstOrNew(['email' => $email]);
        $user->fill(['name' => $name, 'password' => $password, 'daily_target' => 20]);
        $user->acceptCurrentLegal();
        $user->forceFill([
            'role' => $role,
            'premium_until' => $premiumDays ? now()->addDays($premiumDays) : null,
            'created_at' => $joined ?? now()->subDays(30),
        ])->save();

        foreach ($devices as $i => $deviceName) {
            $user->devices()->updateOrCreate(['device_id' => "demo-device-{$user->id}-{$i}"], [
                'name' => $deviceName,
                'last_active_at' => now()->subDays($i + 1),
                'revoked_at' => null,
            ]);
        }

        return $user;
    }

    /**
     * @param  Collection<int, Question>  $questions
     */
    private function history(User $user, Collection $questions, ScoringConfig $config, float $skill): void
    {
        $plans = [
            [AttemptKind::Latihan, 'Latihan TWK Dasar', ['TWK'], 8, 9, 'pk-twk-dasar'],
            [AttemptKind::Latihan, 'Latihan TKP Pelayanan & Sosial Budaya', ['TKP'], 7, 7, 'pk-tkp-dasar'],
            [AttemptKind::Tryout, 'Tryout Mini Gratis #1', ['TWK', 'TIU', 'TKP'], 15, 5, 'pk-to-mini-1'],
            [AttemptKind::Latihan, 'Latihan TIU Campuran Dasar', ['TIU'], 7, 3, 'pk-tiu-dasar'],
            [AttemptKind::Latihan, 'Latihan Bebas · TIU', ['TIU'], 6, 2, null],
            [AttemptKind::TryoutCat, 'Simulasi CAT · SKD CPNS 2024 — Umum', ['TWK', 'TIU', 'TKP'], 45, 1, null],
        ];

        foreach ($plans as $i => [$kind, $title, $categories, $count, $daysAgo, $packageId]) {
            $pool = $questions->filter(fn (Question $q) => in_array($q->category->value, $categories, true))->shuffle()->take($count)->values();
            $finished = now()->subDays($daysAgo)->setTime(19 + $i % 3, 10 * $i);
            $this->finishedAttempt($user, $pool, $config, $skill + $i * 0.04, $kind, $title, $finished, $packageId, wasPaused: $i === 4);
        }
    }

    /**
     * @param  Collection<int, Question>  $questions
     */
    private function catAttempt(User $user, Collection $questions, ScoringConfig $config, float $skill, Carbon $finished): void
    {
        $this->finishedAttempt($user, $questions->shuffle()->values(), $config, $skill, AttemptKind::TryoutCat, 'Simulasi CAT · '.$config->label, $finished, null);
    }

    /**
     * @param  Collection<int, Question>  $pool
     */
    private function finishedAttempt(User $user, Collection $pool, ScoringConfig $config, float $skill, AttemptKind $kind, string $title, Carbon $finished, ?string $packageId, bool $wasPaused = false): void
    {
        $answers = [];
        foreach ($pool as $question) {
            if (mt_rand(0, 99) < 6) {
                continue;
            }
            $chance = $question->category === QuestionCategory::Tiu ? $skill - 0.15 : $skill;
            $hit = mt_rand(0, 999) / 1000 < $chance;
            $options = collect($question->options)->pluck('key');
            $best = $question->bestKey();
            $answers[$question->id] = $hit ? $best : $options->reject(fn (string $key) => $key === $best)->random();
        }

        $used = (int) ($pool->count() * (40 + mt_rand(0, 25)));
        $result = $this->engine->score($pool, $answers, $config, $used);
        $mode = $kind === AttemptKind::Latihan ? AttemptMode::Belajar : AttemptMode::Ujian;

        $attempt = $user->attempts()->make([
            'kind' => $kind,
            'mode' => $mode,
            'title' => $title,
            'package_id' => $packageId,
            'scoring_config_id' => $config->id,
            'question_ids' => $pool->pluck('id')->all(),
            'answers' => $answers,
            'flagged' => [],
            'revealed' => $mode === AttemptMode::Belajar ? $pool->pluck('id')->all() : [],
            'status' => AttemptStatus::Submitted,
            'duration_sec' => $pool->count() * 60,
            'active_sec' => $used,
            'was_paused' => $wasPaused,
            'last_activity_at' => $finished,
        ]);
        $attempt->forceFill([
            'finished_at' => $finished,
            'end_reason' => EndReason::Submit,
            'result' => $result,
            'total' => $result['total'],
            'max_total' => $result['maxTotal'],
            'ranking_eligible' => $kind === AttemptKind::TryoutCat && $mode === AttemptMode::Ujian && ! $wasPaused,
            'created_at' => $finished->copy()->subSeconds($used),
        ])->save();
    }

    private function paidTransaction(User $user, Carbon $at): void
    {
        $this->transaction($user, $at, TransactionStatus::Paid);
    }

    private function transaction(User $user, Carbon $at, TransactionStatus $status, ?string $proof = null): void
    {
        $id = 'GGG-'.$at->format('Ymd').'-'.Str::upper(Str::random(6));
        $user->transactions()->make([
            'id' => $id,
            'plan_id' => 'fokus',
            'plan_name' => 'Fokus 3 Bulan',
            'duration_days' => 90,
            'amount' => 19900,
            'status' => $status,
            'provider' => 'mock',
            'provider_ref' => 'MOCK-'.Str::upper(Str::random(12)),
            'qris_string' => "00020101021226670016ID.GOGOGLORY.WWW0118{$id}DEMO",
            'expires_at' => $at->copy()->addMinutes(15),
            'paid_at' => $status->isPaid() ? $at->copy()->addMinutes(2) : null,
            'proof_path' => $proof,
            'notes' => $proof ? [['at' => $at->toIso8601ZuluString(), 'by' => $user->name, 'text' => 'Pengguna mengunggah bukti pembayaran.']] : [],
        ])->forceFill(['created_at' => $at])->save();
    }
}
