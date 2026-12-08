<?php

namespace Tests\Feature;

use App\Enums\TransactionStatus;
use App\Models\PaymentTransaction;
use App\Models\Question;
use App\Models\ScoringConfig;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function tkpPayload(array $scores): array
    {
        return [
            'category' => 'TKP', 'subcategoryId' => 'tkp-pelayanan-publik', 'type' => 'latihan', 'level' => 'Mudah', 'text' => 'Situasi uji',
            'options' => collect(['A', 'B', 'C', 'D', 'E'])->map(fn (string $key, int $i) => ['key' => $key, 'text' => "Opsi {$key}", 'score' => $scores[$i]])->all(),
            'explanation' => 'Pembahasan', 'reference' => '', 'premium' => false, 'active' => true, 'reviewed' => false,
        ];
    }

    private function pendingManualTransaction(User $user): PaymentTransaction
    {
        return PaymentTransaction::create([
            'id' => 'GGG-20261201-TEST01', 'user_id' => $user->id, 'amount' => 10000,
            'status' => TransactionStatus::AwaitingManualVerification, 'provider' => 'mock', 'provider_ref' => 'MOCK-TEST',
            'qris_string' => 'x', 'expires_at' => now()->addMinutes(15), 'notes' => [],
        ]);
    }

    public function test_non_admin_gets_403_on_admin_endpoints(): void
    {
        $this->actingFromDevice(User::factory()->premium()->create());

        $response = $this->getJson('/api/v1/admin/stats');

        $response->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
    }

    public function test_creating_tkp_question_without_weights_1_to_5_returns_422(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/questions', $this->tkpPayload([1, 2, 3, 4, 7]));

        $response->assertUnprocessable()->assertJsonPath('message', 'Setiap opsi TKP wajib memiliki bobot 1–5.');
        $this->assertDatabaseCount('questions', 0);
    }

    public function test_creating_twk_question_without_answer_key_returns_422(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());
        $payload = [...$this->tkpPayload([1, 2, 3, 4, 5]), 'category' => 'TWK', 'subcategoryId' => 'twk-sejarah', 'answer' => null];

        $response = $this->postJson('/api/v1/admin/questions', $payload);

        $response->assertUnprocessable()->assertJsonPath('message', 'Pilih kunci jawaban.');
    }

    /**
     * @return array<string, mixed>
     */
    private function materialPayload(array $overrides = []): array
    {
        return [
            'title' => 'Materi uji', 'category' => 'TWK', 'subcategory' => 'quick_win', 'theme' => 'Pancasila',
            'level' => 'Mudah', 'premium' => false, 'source' => '', 'readMinutes' => 5, 'content' => 'Isi materi.',
            ...$overrides,
        ];
    }

    public function test_admin_creates_twk_material_with_track_and_theme(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/materials', $this->materialPayload());

        $response->assertCreated()->assertJsonPath('subcategory', 'quick_win')->assertJsonPath('theme', 'Pancasila');
    }

    public function test_twk_material_with_free_text_subcategory_returns_422(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/materials', $this->materialPayload(['subcategory' => 'Pancasila']));

        $response->assertUnprocessable()->assertJsonPath('message', 'Pilih subkategori Materi atau Quick Win.');
    }

    public function test_strategi_material_accepts_free_text_subcategory(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/materials', $this->materialPayload(['category' => 'Strategi', 'subcategory' => 'Waktu']));

        $response->assertCreated()->assertJsonPath('subcategory', 'Waktu');
    }

    public function test_removed_material_category_returns_422(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/materials', $this->materialPayload(['category' => 'Hafalan']));

        $response->assertUnprocessable();
    }

    public function test_admin_creates_tkp_question_as_draft_needing_review(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $response = $this->postJson('/api/v1/admin/questions', $this->tkpPayload([1, 2, 3, 4, 5]));

        $response->assertCreated()->assertJsonPath('reviewed', false)->assertJsonPath('answer', null);
        $this->assertFalse(Question::query()->live()->exists());
    }

    public function test_manual_verification_requires_audit_note(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());
        $transaction = $this->pendingManualTransaction(User::factory()->create());

        $response = $this->postJson("/api/v1/admin/transactions/{$transaction->id}/verify", ['note' => '']);

        $response->assertUnprocessable()->assertJsonPath('message', 'Catatan koreksi wajib diisi untuk jejak audit.');
        $this->assertSame(TransactionStatus::AwaitingManualVerification, $transaction->fresh()->status);
    }

    public function test_manual_verification_with_note_activates_premium_and_records_audit_trail(): void
    {
        $admin = User::factory()->admin()->create(['name' => 'Admin Uji']);
        $buyer = User::factory()->create();
        $this->actingFromDevice($admin);
        $transaction = $this->pendingManualTransaction($buyer);

        $response = $this->postJson("/api/v1/admin/transactions/{$transaction->id}/verify", ['note' => 'Mutasi QRIS cocok']);

        $response->assertOk()
            ->assertJsonPath('status', 'Diverifikasi admin')
            ->assertJsonPath('notes.0.by', 'Admin Uji')
            ->assertJsonPath('notes.0.text', 'Mutasi QRIS cocok');
        $this->assertTrue($buyer->fresh()->isPremium());
    }

    public function test_resetting_devices_revokes_all_sessions_of_the_user(): void
    {
        $member = User::factory()->create();
        $memberHeaders = $this->deviceHeaders($member, 'device-member-1');
        $this->actingFromDevice(User::factory()->admin()->create(), 'device-admin-01')
            ->postJson("/api/v1/admin/users/{$member->id}/reset-devices")
            ->assertOk();
        $this->app['auth']->forgetGuards();

        $response = $this->withHeaders($memberHeaders)->getJson('/api/v1/me');

        $response->assertUnauthorized();
        $this->assertSame(0, $member->tokens()->count());
    }

    public function test_activating_a_config_makes_it_the_only_active_one(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->admin()->create());
        $newId = $this->postJson('/api/v1/admin/configs', [
            'label' => 'SKD CPNS 2026', 'year' => 2026, 'group' => 'Umum', 'durationMin' => 100,
            'composition' => ['TWK' => 30, 'TIU' => 35, 'TKP' => 45], 'passing' => ['TWK' => 65, 'TIU' => 80, 'TKP' => 166, 'total' => 311],
            'correctPoint' => 5, 'wrongPoint' => 0, 'tkpMin' => 1, 'tkpMax' => 5, 'notes' => '',
        ])->assertOk()->json('id');

        $this->postJson("/api/v1/admin/configs/{$newId}/activate")->assertOk();

        $this->assertSame([$newId], ScoringConfig::query()->where('is_active', true)->pluck('id')->all());
    }

    public function test_deleting_question_used_in_history_returns_409(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create(), 'device-member-1')
            ->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => 'pk-twk-dasar', 'mode' => 'ujian'])
            ->assertOk();
        $this->app['auth']->forgetGuards();
        $this->actingFromDevice(User::factory()->admin()->create(), 'device-admin-01');

        $response = $this->deleteJson('/api/v1/admin/questions/twk-01');

        $response->assertConflict()->assertJsonPath('code', 'IN_USE');
        $this->assertModelExists(Question::find('twk-01'));
    }
}
