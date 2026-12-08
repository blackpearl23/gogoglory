<?php

namespace Tests\Feature;

use App\Models\Package;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Regresi untuk temuan Laporan QA Tahap 1 (B-02, B-03, B-05, B-07, B-10).
 */
class QaFixesTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function configPayload(array $overrides = []): array
    {
        return array_replace_recursive([
            'label' => 'SKD Uji', 'year' => 2026, 'group' => 'Umum', 'durationMin' => 100,
            'composition' => ['TWK' => 30, 'TIU' => 35, 'TKP' => 45],
            'passing' => ['TWK' => 65, 'TIU' => 80, 'TKP' => 166, 'total' => 311],
            'correctPoint' => 5, 'wrongPoint' => 0, 'tkpMin' => 1, 'tkpMax' => 5, 'notes' => '',
        ], $overrides);
    }

    private function startPackage(string $packageId): string
    {
        return $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => $packageId, 'mode' => 'ujian'])->assertOk()->json('attemptId');
    }

    public function test_config_with_passing_above_maximum_is_rejected(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/configs', $this->configPayload(['passing' => ['TWK' => 999]]));

        $response->assertUnprocessable()->assertJsonPath('message', 'Ambang batas TWK (999) melebihi nilai maksimum (150).');
    }

    public function test_config_with_tkp_min_not_below_max_is_rejected(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/configs', $this->configPayload(['tkpMin' => 5, 'tkpMax' => 5]));

        $response->assertUnprocessable()->assertJsonPath('message', 'Bobot TKP minimum harus lebih kecil dari maksimum.');
    }

    public function test_config_used_by_attempts_cannot_be_edited(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $this->startPackage('pk-twk-dasar');
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->getJson('/api/v1/admin/configs')->assertJsonPath('configs.0.inUse', true);
        $this->putJson('/api/v1/admin/configs/cfg-2024-umum', $this->configPayload())->assertConflict()->assertJsonPath('code', 'CONFIG_IN_USE');
    }

    public function test_latihan_package_cannot_contain_tryout_questions(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/packages', [
            'name' => 'Campur', 'kind' => 'latihan', 'questionIds' => ['twk-01', 'twk-03'], 'durationMin' => 5,
        ]);

        $response->assertUnprocessable()->assertJsonPath('message', 'Paket latihan hanya boleh berisi soal jenis Latihan. Tidak cocok: twk-03.');
    }

    public function test_question_type_cannot_change_while_used_by_package_of_other_kind(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->admin()->create());
        $question = collect($this->getJson('/api/v1/admin/questions')->json('data') ?? $this->getJson('/api/v1/admin/questions')->json())->firstWhere('id', 'twk-01');

        $response = $this->putJson('/api/v1/admin/questions/twk-01', [...$question, 'type' => 'tryout']);

        $response->assertUnprocessable();
        $this->assertStringContainsString('Latihan TWK Dasar', $response->json('message'));
    }

    public function test_editing_a_question_does_not_change_an_existing_attempt_result(): void
    {
        $this->seedContent();
        Package::create([
            'id' => 'pk-one', 'name' => 'Satu soal', 'description' => '', 'kind' => 'latihan',
            'question_ids' => ['twk-01'], 'duration_min' => null, 'is_premium' => false, 'is_active' => true,
        ]);
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $attemptId = $this->startPackage('pk-one');

        // Admin mengganti kunci twk-01 dari D ke A setelah peserta mulai.
        $this->actingFromDevice(User::factory()->admin()->create());
        $question = collect($this->getJson('/api/v1/admin/questions')->json('data') ?? $this->getJson('/api/v1/admin/questions')->json())->firstWhere('id', 'twk-01');
        $this->putJson('/api/v1/admin/questions/twk-01', [...$question, 'answer' => 'A'])->assertOk();

        $this->actingFromDevice($user);
        $this->postJson("/api/v1/attempts/{$attemptId}/submit", ['answers' => ['twk-01' => 'D']])->assertOk();

        $this->getJson("/api/v1/attempts/{$attemptId}/result")->assertJsonPath('result.perCat.TWK.correct', 1);
        $this->getJson("/api/v1/attempts/{$attemptId}/review")->assertJsonPath('0.correctKey', 'D')->assertJsonPath('0.status', 'benar');
    }

    public function test_scaled_passing_threshold_rounds_up(): void
    {
        $this->seedContent();
        Package::create([
            'id' => 'pk-one', 'name' => 'Satu soal', 'description' => '', 'kind' => 'latihan',
            'question_ids' => ['twk-01'], 'duration_min' => null, 'is_premium' => false, 'is_active' => true,
        ]);
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-one');
        $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk();

        // 65 × 1/30 = 2,17 → 3 (tidak lebih longgar dari aturan resmi).
        $this->getJson("/api/v1/attempts/{$attemptId}/result")->assertJsonPath('result.perCat.TWK.passing', 3);
    }

    public function test_premium_can_be_renewed_only_within_the_renewal_window(): void
    {
        $farFromExpiry = User::factory()->create(['premium_until' => now()->addDays(200)]);
        $this->actingFromDevice($farFromExpiry);
        $this->postJson('/api/v1/payments', ['planId' => 'juara'])->assertConflict()->assertJsonPath('code', 'ALREADY_PREMIUM');

        $nearExpiry = User::factory()->create(['premium_until' => now()->addDays(10)]);
        $this->actingFromDevice($nearExpiry);
        $this->postJson('/api/v1/payments', ['planId' => 'juara'])->assertSuccessful();
    }

    public function test_manual_premium_grant_requires_a_reason_and_is_audited(): void
    {
        $admin = User::factory()->admin()->create();
        $user = User::factory()->create();
        $this->actingFromDevice($admin);

        $this->patchJson("/api/v1/admin/users/{$user->id}", ['action' => 'grant-premium'])
            ->assertUnprocessable()->assertJsonPath('message', 'Alasan wajib diisi untuk jejak audit.');
        $this->patchJson("/api/v1/admin/users/{$user->id}", ['action' => 'grant-premium', 'note' => 'Kompensasi gangguan'])->assertOk();

        $this->assertTrue($user->fresh()->isPremium());
        $this->assertDatabaseHas('admin_audit_logs', ['admin_id' => $admin->id, 'user_id' => $user->id, 'action' => 'grant-premium', 'note' => 'Kompensasi gangguan']);
        $users = $this->getJson('/api/v1/admin/users')->assertOk()->json();
        $audit = collect($users['data'] ?? $users)->firstWhere('id', (string) $user->id)['audit'];
        $this->assertSame('Kompensasi gangguan', $audit[0]['note']);
    }

    public function test_admin_can_log_out_a_single_device(): void
    {
        $user = User::factory()->create();
        $this->deviceHeaders($user, 'device-a');
        $this->deviceHeaders($user, 'device-b');
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->deleteJson("/api/v1/admin/users/{$user->id}/devices/device-a")->assertOk();

        $this->assertSame(['device-b'], $user->devices()->active()->pluck('device_id')->all());
        $this->assertSame(['device-b'], $user->tokens()->pluck('name')->all());
    }

    public function test_forgot_password_emails_a_frontend_link_and_token_resets_once(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'lupa@mail.id']);
        $this->deviceHeaders($user, 'device-old');

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'lupa@mail.id'])->assertOk();

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $notification) use ($user, &$token) {
            $token = $notification->token;

            return str_starts_with($notification->toMail($user)->actionUrl, 'http://localhost:5173/reset-password?token=');
        });

        $payload = ['token' => $token, 'email' => 'lupa@mail.id', 'password' => 'rahasia-baru'];
        $this->postJson('/api/v1/auth/reset-password', $payload)->assertOk();
        $this->assertTrue(Hash::check('rahasia-baru', $user->fresh()->password));
        $this->assertSame(0, $user->tokens()->count());

        // Token sekali pakai.
        $this->postJson('/api/v1/auth/reset-password', $payload)->assertUnprocessable();
    }

    public function test_free_explanation_quota_is_per_day_not_per_attempt(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $first = $this->startPackage('pk-twk-dasar');
        $this->postJson("/api/v1/attempts/{$first}/submit")->assertOk();
        $firstReview = collect($this->getJson("/api/v1/attempts/{$first}/review")->json());
        $this->assertSame(5, $firstReview->whereNotNull('explanation')->count());

        // Mengulang paket yang sama tidak membuka soal ke-6: kuota hari ini sudah habis.
        $second = $this->startPackage('pk-twk-dasar');
        $this->postJson("/api/v1/attempts/{$second}/submit")->assertOk();
        $secondReview = collect($this->getJson("/api/v1/attempts/{$second}/review")->json());

        $this->assertSame(
            $firstReview->whereNotNull('explanation')->pluck('id')->sort()->values()->all(),
            $secondReview->whereNotNull('explanation')->pluck('id')->sort()->values()->all(),
        );
    }
}
