<?php

namespace Tests\Feature;

use App\Enums\TransactionStatus;
use App\Models\PaymentTransaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PaymentTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @param  array<string, mixed>  $payload
     */
    private function sendWebhook(array $payload, ?string $signature = null): TestResponse
    {
        $body = json_encode($payload);

        return $this->call('POST', '/api/v1/webhooks/qris', server: [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_SIGNATURE' => $signature ?? hash_hmac('sha256', $body, 'test-webhook-secret'),
        ], content: $body);
    }

    public function test_creating_payment_returns_pending_qris_for_the_plan_price_and_reuses_it(): void
    {
        $this->actingFromDevice(User::factory()->create());

        $first = $this->postJson('/api/v1/payments', ['planId' => 'juara']);
        $second = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->assertOk();

        $first->assertCreated()
            ->assertJsonPath('amount', 49900)->assertJsonPath('planName', 'Juara 1 Tahun')
            ->assertJsonPath('status', 'Menunggu pembayaran');
        $this->assertNotSame('', $first->json('qrisString'));
        $this->assertSame($first->json('id'), $second->json('id'));
        $this->assertDatabaseCount('payment_transactions', 1);
    }

    public function test_premium_user_cannot_create_payment_and_gets_409(): void
    {
        $this->actingFromDevice(User::factory()->premium()->create());

        $response = $this->postJson('/api/v1/payments', ['planId' => 'juara']);

        $response->assertConflict()->assertJsonPath('code', 'ALREADY_PREMIUM');
    }

    public function test_signed_paid_webhook_activates_premium_for_365_days_once(): void
    {
        $this->freezeSecond();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');
        $reference = PaymentTransaction::find($paymentId)->provider_ref;

        $this->sendWebhook(['reference' => $reference, 'status' => 'paid', 'amount' => 49900])->assertOk();
        $this->sendWebhook(['reference' => $reference, 'status' => 'paid', 'amount' => 49900])->assertOk();

        $this->assertSame(TransactionStatus::Paid, PaymentTransaction::find($paymentId)->status);
        $this->assertTrue($user->fresh()->premium_until->equalTo(now()->addDays(365)));
    }

    public function test_webhook_with_invalid_signature_returns_401_and_changes_nothing(): void
    {
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');
        $reference = PaymentTransaction::find($paymentId)->provider_ref;

        $response = $this->sendWebhook(['reference' => $reference, 'status' => 'paid', 'amount' => 49900], 'tanda-tangan-palsu');

        $response->assertUnauthorized()->assertJsonPath('code', 'INVALID_SIGNATURE');
        $this->assertSame(TransactionStatus::Pending, PaymentTransaction::find($paymentId)->status);
        $this->assertNull($user->fresh()->premium_until);
    }

    public function test_webhook_with_mismatched_amount_requires_manual_verification(): void
    {
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');
        $reference = PaymentTransaction::find($paymentId)->provider_ref;

        $this->sendWebhook(['reference' => $reference, 'status' => 'paid', 'amount' => 1000])->assertOk();

        $this->assertSame(TransactionStatus::AwaitingManualVerification, PaymentTransaction::find($paymentId)->status);
        $this->assertNull($user->fresh()->premium_until);
    }

    public function test_simulated_callback_goes_through_signature_check_and_activates_premium(): void
    {
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');

        $response = $this->postJson("/api/v1/payments/{$paymentId}/simulate-callback", ['result' => 'success']);

        $response->assertOk()->assertJsonPath('status', 'Berhasil');
        $this->assertTrue($user->fresh()->isPremium());
    }

    public function test_uploading_proof_stores_file_privately_and_awaits_manual_verification(): void
    {
        Storage::fake('local');
        $this->actingFromDevice(User::factory()->create());
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');

        $response = $this->post("/api/v1/payments/{$paymentId}/proof", ['proof' => UploadedFile::fake()->image('bukti.jpg')], ['Accept' => 'application/json']);

        $response->assertOk()->assertJsonPath('status', 'Menunggu verifikasi manual');
        Storage::disk('local')->assertExists(PaymentTransaction::find($paymentId)->proof_path);
    }

    public function test_proof_upload_rejects_non_image_with_422_message(): void
    {
        Storage::fake('local');
        $this->actingFromDevice(User::factory()->create());
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');

        $response = $this->post("/api/v1/payments/{$paymentId}/proof", ['proof' => UploadedFile::fake()->create('bukti.pdf', 10, 'application/pdf')], ['Accept' => 'application/json']);

        $response->assertUnprocessable()->assertJsonPath('message', 'Bukti harus berupa gambar.');
    }

    public function test_pending_payment_expires_after_15_minutes(): void
    {
        $this->actingFromDevice(User::factory()->create());
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');
        $this->travel(16)->minutes();

        $response = $this->getJson("/api/v1/payments/{$paymentId}");

        $response->assertOk()->assertJsonPath('status', 'Kedaluwarsa');
    }

    public function test_another_users_payment_returns_404(): void
    {
        $this->actingFromDevice(User::factory()->create(), 'device-owner-01');
        $paymentId = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->json('id');
        $this->app['auth']->forgetGuards();
        $this->actingFromDevice(User::factory()->create(), 'device-intruder');

        $response = $this->getJson("/api/v1/payments/{$paymentId}");

        $response->assertNotFound();
    }
}
