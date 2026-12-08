<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Auth\GoogleJwksVerifier;
use App\Services\Auth\GoogleTokenVerifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F7: login dengan Google.
 */
class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // Credential tiruan "ok|sub|email|nama"; selain itu dianggap tidak valid (tanda tangan/aud/exp salah).
        $this->app->instance(GoogleTokenVerifier::class, new class implements GoogleTokenVerifier
        {
            public function verify(string $credential): ?array
            {
                $parts = explode('|', $credential);

                return $parts[0] === 'ok' ? ['sub' => $parts[1], 'email' => $parts[2], 'name' => $parts[3] ?? ''] : null;
            }
        });
    }

    private function google(string $credential, string $device = 'device-g-0001', array $extra = []): TestResponse
    {
        return $this->withHeader('X-Device-Id', $device)->postJson('/api/v1/auth/google', ['credential' => $credential, ...$extra]);
    }

    public function test_new_user_signs_up_without_password_and_next_login_uses_google_sub(): void
    {
        $this->google('ok|sub-1|rina@gmail.com|Rina', extra: ['consent' => true])
            ->assertOk()->assertJsonPath('isNewUser', true)->assertJsonPath('user.authProviders', ['google'])->assertJsonPath('user.needsConsent', false);

        // Email Google berubah, akun tetap sama berdasarkan sub.
        $this->google('ok|sub-1|rina.baru@gmail.com|Rina')->assertOk()->assertJsonPath('isNewUser', false)->assertJsonPath('user.email', 'rina@gmail.com');
        $this->assertSame(1, User::query()->count());
    }

    public function test_existing_password_account_is_not_merged_automatically(): void
    {
        User::factory()->create(['email' => 'sari@gmail.com']);

        $this->google('ok|sub-2|sari@gmail.com|Sari')->assertConflict()->assertJsonPath('code', 'EMAIL_EXISTS_PASSWORD');
    }

    public function test_invalid_token_is_rejected_with_401(): void
    {
        $this->google('palsu')->assertUnauthorized()->assertJsonPath('code', 'INVALID_GOOGLE_TOKEN');
    }

    public function test_real_verifier_rejects_malformed_or_unsigned_tokens(): void
    {
        $b64 = fn (string $json) => rtrim(strtr(base64_encode($json), '+/', '-_'), '=');
        $unsigned = $b64('{"alg":"none"}').'.'.$b64('{"aud":"client-id"}').'.';

        $this->assertNull((new GoogleJwksVerifier('client-id'))->verify('bukan.jwt'));
        $this->assertNull((new GoogleJwksVerifier('client-id'))->verify($unsigned));
        $this->assertNull((new GoogleJwksVerifier(null))->verify($unsigned));
    }

    public function test_three_device_limit_also_applies_to_google_login(): void
    {
        $user = User::factory()->google('sub-3')->create();
        foreach (['device-a-0001', 'device-b-0001', 'device-c-0001'] as $device) {
            $this->deviceHeaders($user, $device);
        }

        $this->google('ok|sub-3|x@gmail.com', 'device-d-0001')->assertForbidden()->assertJsonPath('code', 'DEVICE_LIMIT');
    }

    public function test_google_account_can_create_a_password_and_only_then_unlink(): void
    {
        $this->actingFromDevice(User::factory()->google('sub-4')->create());

        $this->deleteJson('/api/v1/me/google/link')->assertConflict()->assertJsonPath('code', 'PASSWORD_REQUIRED');
        $this->postJson('/api/v1/me/password', ['password' => 'rahasia123'])->assertOk()->assertJsonPath('authProviders', ['password', 'google']);
        $this->deleteJson('/api/v1/me/google/link')->assertOk()->assertJsonPath('authProviders', ['password']);
    }

    public function test_linking_google_requires_the_current_password(): void
    {
        $this->actingFromDevice(User::factory()->create());

        $this->postJson('/api/v1/me/google/link', ['credential' => 'ok|sub-5|a@gmail.com', 'password' => 'salah'])->assertUnprocessable();
        $this->postJson('/api/v1/me/google/link', ['credential' => 'ok|sub-5|a@gmail.com', 'password' => 'password'])->assertOk()->assertJsonPath('authProviders', ['password', 'google']);
    }

    public function test_password_login_is_refused_for_google_only_account(): void
    {
        User::factory()->google('sub-6')->create(['email' => 'g@gmail.com']);

        $this->withHeader('X-Device-Id', 'device-g-0001')->postJson('/api/v1/auth/login', ['email' => 'g@gmail.com', 'password' => 'apa-saja'])->assertUnauthorized();
    }
}
