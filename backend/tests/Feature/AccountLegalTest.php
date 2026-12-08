<?php

namespace Tests\Feature;

use App\Models\PaymentTransaction;
use App\Models\User;
use Database\Seeders\SupportSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F4 (bantuan) & F5 (legal, persetujuan, hapus akun).
 */
class AccountLegalTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(SupportSeeder::class);
    }

    public function test_support_info_and_legal_documents_are_public(): void
    {
        $this->getJson('/api/v1/support/info')->assertOk()->assertJsonPath('whatsapp', '6281288312512')->assertJsonCount(10, 'faqs');
        $this->getJson('/api/v1/legal/privacy')->assertOk()->assertJsonPath('version', 1);
        $this->getJson('/api/v1/legal/terms')->assertOk();
        $this->getJson('/api/v1/legal/lain')->assertNotFound();
    }

    public function test_admin_can_change_the_whatsapp_number_without_deploy(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->putJson('/api/v1/admin/settings/support', ['whatsapp' => '0811-1111-2222', 'hours' => 'Senin–Jumat 09.00–17.00 WIB'])->assertOk()->assertJsonPath('whatsapp', '6281111112222');
        $this->putJson('/api/v1/admin/settings/support', ['whatsapp' => '12', 'hours' => 'x'])->assertUnprocessable();
        $this->getJson('/api/v1/support/info')->assertJsonPath('whatsapp', '6281111112222');
    }

    public function test_registration_requires_consent_and_stores_the_versions(): void
    {
        $payload = ['name' => 'Sari Peserta', 'email' => 'sari@mail.id', 'password' => 'rahasia123'];
        $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/register', $payload)->assertUnprocessable();

        $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/register', [...$payload, 'consent' => true])->assertOk()->assertJsonPath('user.needsConsent', false);

        $this->assertDatabaseHas('users', ['email' => 'sari@mail.id', 'terms_version' => 2, 'privacy_version' => 1]);
    }

    public function test_new_policy_version_blocks_the_app_until_accepted(): void
    {
        $user = User::factory()->create();
        $this->actingFromDevice(User::factory()->admin()->create());
        $this->putJson('/api/v1/admin/legal/terms', ['content' => '## Syarat baru', 'newVersion' => true])->assertUnprocessable();
        $this->putJson('/api/v1/admin/legal/terms', ['content' => '## Syarat baru', 'newVersion' => true, 'changeSummary' => 'Kebijakan pengembalian dana diperjelas.'])->assertOk()->assertJsonPath('version', 3);

        $this->actingFromDevice($user);
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('needsConsent', true);
        $this->getJson('/api/v1/dashboard/summary')->assertForbidden()->assertJsonPath('code', 'CONSENT_REQUIRED');

        $this->postJson('/api/v1/me/consent')->assertOk()->assertJsonPath('needsConsent', false);
        $this->assertSame(3, $user->fresh()->terms_version);
    }

    public function test_delete_request_needs_password_and_confirmation_and_logs_out_every_device(): void
    {
        $user = User::factory()->create();
        $this->deviceHeaders($user, 'device-other-01');
        $this->actingFromDevice($user);

        $this->postJson('/api/v1/me/delete-request', ['confirm' => 'HAPUS', 'password' => 'salah'])->assertUnprocessable();
        $this->postJson('/api/v1/me/delete-request', ['confirm' => 'hapus', 'password' => 'password'])->assertUnprocessable();
        $this->postJson('/api/v1/me/delete-request', ['confirm' => 'HAPUS', 'password' => 'password'])->assertOk();

        $this->assertNotNull($user->fresh()->deletion_requested_at);
        $this->assertSame(0, $user->tokens()->count());
    }

    public function test_login_within_grace_period_can_cancel_the_deletion(): void
    {
        $user = User::factory()->create(['deletion_requested_at' => now()->subDays(3)]);
        $this->actingFromDevice($user);

        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('deletionScheduledAt', $user->fresh()->deletionScheduledAt()->toIso8601ZuluString());
        $this->getJson('/api/v1/dashboard/summary')->assertForbidden()->assertJsonPath('code', 'DELETION_PENDING');

        $this->postJson('/api/v1/me/delete-request/cancel')->assertOk()->assertJsonPath('deletionScheduledAt', null);
        $this->assertNull($user->fresh()->deletion_requested_at);
    }

    public function test_after_grace_period_personal_data_is_removed_but_transactions_stay_anonymous(): void
    {
        $user = User::factory()->create(['email' => 'hapus@mail.id']);
        $user->forceFill(['deletion_requested_at' => now()->subDays(8)])->save();
        PaymentTransaction::query()->forceCreate([
            'id' => 'GGG-20261201-ABCDEF', 'user_id' => $user->id, 'amount' => 10000, 'status' => 'Berhasil', 'provider' => 'mock',
            'qris_string' => 'x', 'expires_at' => now(), 'paid_at' => now(), 'notes' => [],
        ]);

        $this->artisan('gogoglory:daily')->assertSuccessful();

        $user->refresh();
        $this->assertNotNull($user->anonymized_at);
        $this->assertSame('Akun terhapus', $user->name);
        $this->assertNull($user->password);
        $this->assertSame(1, PaymentTransaction::query()->where('user_id', $user->id)->count());
        // Email boleh dipakai mendaftar lagi.
        $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/register', ['name' => 'Baru Lagi', 'email' => 'hapus@mail.id', 'password' => 'rahasia123', 'consent' => true])->assertOk();
    }

    public function test_admin_can_purge_early_only_with_a_note(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['deletion_requested_at' => now()])->save();
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->postJson("/api/v1/admin/users/{$user->id}/purge")->assertUnprocessable();
        $this->postJson("/api/v1/admin/users/{$user->id}/purge", ['note' => 'Permintaan tertulis via email 3 Des'])->assertOk();

        $this->assertNotNull($user->fresh()->anonymized_at);
        $this->assertDatabaseHas('admin_audit_logs', ['user_id' => $user->id, 'action' => 'purge']);
    }
}
