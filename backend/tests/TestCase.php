<?php

namespace Tests;

use App\Models\User;
use App\Services\Auth\DeviceSessionService;
use Database\Seeders\ContentSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /**
     * Pengaman: RefreshDatabase tidak boleh pernah menyentuh database pengembangan/produksi.
     */
    protected function setUp(): void
    {
        parent::setUp();

        if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== ':memory:') {
            $this->fail('Tes harus berjalan di SQLite in-memory. Periksa env DB_* yang menimpa phpunit.xml.');
        }
    }

    /**
     * Login sebagai pengguna dari satu perangkat; header Authorization & X-Device-Id dipasang untuk request berikutnya.
     */
    protected function actingFromDevice(User $user, string $deviceId = 'device-test-0001'): static
    {
        // Guard menyimpan user yang sudah di-resolve; lupakan agar pergantian akun di tengah tes berlaku.
        $this->app['auth']->forgetGuards();

        return $this->withHeaders($this->deviceHeaders($user, $deviceId));
    }

    /**
     * @return array{Authorization: string, X-Device-Id: string}
     */
    protected function deviceHeaders(User $user, string $deviceId): array
    {
        $token = app(DeviceSessionService::class)->open($user, $deviceId, 'Mozilla/5.0 (Windows NT 10.0) Chrome/130');

        return ['Authorization' => "Bearer {$token}", 'X-Device-Id' => $deviceId];
    }

    /**
     * Konten nyata (konfigurasi SKD baseline, bank soal contoh, paket) sebagai fixture.
     */
    protected function seedContent(): void
    {
        $this->seed(ContentSeeder::class);
    }
}
