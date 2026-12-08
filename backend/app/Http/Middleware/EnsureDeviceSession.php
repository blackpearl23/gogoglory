<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Memastikan token dipakai dari perangkat yang sama (X-Device-Id), perangkat belum dikeluarkan,
 * dan akun tidak dinonaktifkan. Dijalankan setelah auth:sanctum.
 */
class EnsureDeviceSession
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        if (! $token instanceof PersonalAccessToken) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Sesi berakhir. Silakan masuk kembali.');
        }

        $device = $user->devices()->where('device_id', $token->name)->first();

        if ($request->header('X-Device-Id') !== $token->name || ! $device?->isActive()) {
            $token->delete();

            throw new ApiException(401, 'SESSION_REVOKED', 'Perangkat ini telah dikeluarkan dari akun.');
        }

        if ($user->isSuspended()) {
            throw new ApiException(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.');
        }

        // Kurangi tulis ke DB: perbarui "aktif terakhir" paling sering sekali per menit.
        if ($device->last_active_at->lt(now()->subMinute())) {
            $device->forceFill(['last_active_at' => now()])->save();
        }

        $request->attributes->set('device', $device);

        return $next($request);
    }
}
