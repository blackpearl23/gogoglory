<?php

namespace App\Services\Auth;

/**
 * Verifikasi ID token "Sign in with Google" (PRD F7). Diganti fake di tes.
 */
interface GoogleTokenVerifier
{
    /**
     * Klaim token yang sudah terverifikasi, atau null bila tidak valid.
     *
     * @return array{sub: string, email: string, name: string}|null
     */
    public function verify(string $credential): ?array;
}
