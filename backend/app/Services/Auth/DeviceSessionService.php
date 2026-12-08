<?php

namespace App\Services\Auth;

use App\Exceptions\ApiException;
use App\Models\User;
use App\Models\UserDevice;
use Illuminate\Support\Facades\DB;

/**
 * Satu token Sanctum per perangkat (nama token = X-Device-Id).
 * Batas perangkat aktif ditegakkan saat login; perangkat berikutnya DITOLAK.
 */
class DeviceSessionService
{
    public function open(User $user, string $deviceId, ?string $userAgent): string
    {
        return DB::transaction(function () use ($user, $deviceId, $userAgent) {
            // Kunci baris user agar dua login paralel tidak melewati batas perangkat.
            User::query()->whereKey($user->id)->lockForUpdate()->first();

            $device = $user->devices()->where('device_id', $deviceId)->first();

            if (! $device?->isActive()) {
                $active = $user->devices()->active()->orderByDesc('last_active_at')->get();
                $limit = (int) config('gogoglory.max_devices');

                if (! $user->isAdmin() && $active->count() >= $limit) {
                    throw new ApiException(403, 'DEVICE_LIMIT', "Akun aktif di {$limit} perangkat. Logout dari salah satunya, atau hubungi admin.", [
                        'devices' => $active->map(fn (UserDevice $d) => ['name' => $d->name, 'lastActive' => $d->last_active_at->toIso8601ZuluString()])->all(),
                    ]);
                }
            }

            $user->devices()->updateOrCreate(
                ['device_id' => $deviceId],
                ['name' => self::describe($userAgent), 'last_active_at' => now(), 'revoked_at' => null],
            );

            return $user->createToken($deviceId)->plainTextToken;
        });
    }

    /**
     * Keluarkan perangkat: tandai dicabut dan hapus semua tokennya.
     */
    public function revoke(User $user, string $deviceId): void
    {
        $user->devices()->where('device_id', $deviceId)->update(['revoked_at' => now()]);
        $user->tokens()->where('name', $deviceId)->delete();
    }

    public function revokeAll(User $user, ?string $exceptDeviceId = null): void
    {
        $user->devices()->active()
            ->when($exceptDeviceId, fn ($query) => $query->where('device_id', '!=', $exceptDeviceId))
            ->update(['revoked_at' => now()]);
        $user->tokens()
            ->when($exceptDeviceId, fn ($query) => $query->where('name', '!=', $exceptDeviceId))
            ->delete();
    }

    public static function describe(?string $userAgent): string
    {
        $ua = (string) $userAgent;
        $os = match (true) {
            str_contains($ua, 'Android') => 'Android',
            str_contains($ua, 'iPhone'), str_contains($ua, 'iPad') => 'iOS',
            str_contains($ua, 'Windows') => 'Windows',
            str_contains($ua, 'Mac') => 'macOS',
            str_contains($ua, 'Linux') => 'Linux',
            default => 'Perangkat',
        };
        $browser = match (true) {
            str_contains($ua, 'Edg/') => 'Edge',
            str_contains($ua, 'Chrome/') => 'Chrome',
            str_contains($ua, 'Firefox/') => 'Firefox',
            str_contains($ua, 'Safari/') => 'Safari',
            default => 'Browser',
        };

        return "{$os} · {$browser}";
    }
}
