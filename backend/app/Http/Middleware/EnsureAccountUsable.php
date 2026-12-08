<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Akun yang dijadwalkan hapus atau belum menyetujui kebijakan terbaru tidak bisa memakai aplikasi (PRD F5),
 * kecuali route untuk membaca profil, menyetujui, membatalkan penghapusan, dan keluar. Admin dikecualikan.
 */
class EnsureAccountUsable
{
    private const ALLOWED = ['api/v1/me', 'api/v1/me/consent', 'api/v1/me/delete-request/cancel', 'api/v1/auth/logout'];

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || $user->isAdmin() || in_array($request->path(), self::ALLOWED, true)) {
            return $next($request);
        }
        if ($user->deletion_requested_at) {
            throw new ApiException(403, 'DELETION_PENDING', 'Akun ini dijadwalkan untuk dihapus. Batalkan penghapusan untuk melanjutkan.');
        }
        if ($user->needsConsent()) {
            throw new ApiException(403, 'CONSENT_REQUIRED', 'Setujui Syarat & Ketentuan dan Kebijakan Privasi terbaru untuk melanjutkan.');
        }

        return $next($request);
    }
}
