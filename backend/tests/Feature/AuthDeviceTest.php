<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthDeviceTest extends TestCase
{
    use RefreshDatabase;

    public function test_register_returns_token_and_free_profile(): void
    {
        $response = $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/register', [
            'name' => 'Sari Peserta',
            'email' => 'Sari@Mail.id',
            'password' => 'rahasia123',
            'consent' => true,
        ]);

        $response->assertOk()
            ->assertJsonPath('user.email', 'sari@mail.id')
            ->assertJsonPath('user.premium.active', false)
            ->assertJsonStructure(['token']);
        $this->assertDatabaseHas('user_devices', ['device_id' => 'device-new-0001', 'revoked_at' => null]);
    }

    public function test_register_rejects_duplicate_email_with_422(): void
    {
        User::factory()->create(['email' => 'sari@mail.id']);

        $response = $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/register', [
            'name' => 'Sari Peserta',
            'email' => 'sari@mail.id',
            'password' => 'rahasia123',
            'consent' => true,
        ]);

        $response->assertUnprocessable()
            ->assertExactJson(['code' => 'VALIDATION', 'message' => 'Email sudah terdaftar. Silakan masuk.']);
    }

    public function test_login_rejects_wrong_password_with_401(): void
    {
        $user = User::factory()->create();

        $response = $this->withHeader('X-Device-Id', 'device-new-0001')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'salah-sekali',
        ]);

        $response->assertUnauthorized()->assertJsonPath('code', 'INVALID_CREDENTIALS');
    }

    public function test_login_rejects_fourth_device_with_403_and_lists_active_devices(): void
    {
        $user = User::factory()->create();
        foreach (['device-a-0001', 'device-b-0001', 'device-c-0001'] as $deviceId) {
            $this->actingFromDevice($user, $deviceId);
        }

        $response = $this->withHeader('X-Device-Id', 'device-d-0001')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertForbidden()
            ->assertJsonPath('code', 'DEVICE_LIMIT')
            ->assertJsonPath('message', 'Akun aktif di 3 perangkat. Logout dari salah satunya, atau hubungi admin.')
            ->assertJsonCount(3, 'data.devices');
        $this->assertDatabaseMissing('user_devices', ['device_id' => 'device-d-0001']);
    }

    public function test_login_again_from_known_device_is_allowed_at_device_limit(): void
    {
        $user = User::factory()->create();
        foreach (['device-a-0001', 'device-b-0001', 'device-c-0001'] as $deviceId) {
            $this->actingFromDevice($user, $deviceId);
        }

        $response = $this->withHeader('X-Device-Id', 'device-b-0001')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertOk();
    }

    public function test_admin_is_not_limited_by_device_count(): void
    {
        $admin = User::factory()->admin()->create();
        foreach (['device-a-0001', 'device-b-0001', 'device-c-0001'] as $deviceId) {
            $this->actingFromDevice($admin, $deviceId);
        }

        $response = $this->withHeader('X-Device-Id', 'device-d-0001')->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'password',
        ]);

        $response->assertOk();
    }

    public function test_token_used_from_another_device_returns_401_session_revoked(): void
    {
        $user = User::factory()->create();
        $this->actingFromDevice($user, 'device-a-0001');

        $response = $this->withHeader('X-Device-Id', 'device-x-0001')->getJson('/api/v1/me');

        $response->assertUnauthorized()->assertJsonPath('code', 'SESSION_REVOKED');
    }

    public function test_logging_out_another_device_revokes_its_access(): void
    {
        $user = User::factory()->create();
        $other = $this->deviceHeaders($user, 'device-b-0001');
        $this->actingFromDevice($user, 'device-a-0001')->deleteJson('/api/v1/me/devices/device-b-0001')->assertOk();
        $this->app['auth']->forgetGuards();

        $response = $this->withHeaders($other)->getJson('/api/v1/me');

        $response->assertUnauthorized();
        $this->assertNotNull($user->devices()->where('device_id', 'device-b-0001')->value('revoked_at'));
    }

    public function test_suspended_user_cannot_login_and_gets_403(): void
    {
        $user = User::factory()->suspended()->create();

        $response = $this->withHeader('X-Device-Id', 'device-a-0001')->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
        ]);

        $response->assertForbidden()->assertJsonPath('code', 'SUSPENDED');
    }

    public function test_request_without_token_returns_401(): void
    {
        $response = $this->getJson('/api/v1/me');

        $response->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
    }
}
