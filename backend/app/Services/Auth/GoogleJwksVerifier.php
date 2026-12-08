<?php

namespace App\Services\Auth;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Verifikasi ID token Google tanpa dependensi tambahan: tanda tangan RS256 dengan kunci publik JWKS Google
 * (di-cache), lalu aud = Client ID, iss = Google, exp belum lewat, email_verified = true.
 * Token tidak disimpan setelah diverifikasi.
 */
class GoogleJwksVerifier implements GoogleTokenVerifier
{
    private const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

    private const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

    public function __construct(private readonly ?string $clientId) {}

    public function verify(string $credential): ?array
    {
        if (! $this->clientId) {
            return null;
        }

        $parts = explode('.', $credential);
        if (count($parts) !== 3) {
            return null;
        }
        [$head64, $body64, $sig64] = $parts;
        $header = json_decode($this->b64($head64), true);
        $claims = json_decode($this->b64($body64), true);
        if (! is_array($header) || ! is_array($claims) || ($header['alg'] ?? null) !== 'RS256' || empty($header['kid'])) {
            return null;
        }

        $jwk = collect($this->keys())->firstWhere('kid', $header['kid']);
        if (! $jwk) {
            return null;
        }
        $pem = $this->pemFromJwk($jwk['n'], $jwk['e']);
        if (openssl_verify("{$head64}.{$body64}", $this->b64($sig64), $pem, OPENSSL_ALGO_SHA256) !== 1) {
            return null;
        }

        $now = time();
        $valid = ($claims['aud'] ?? null) === $this->clientId
            && in_array($claims['iss'] ?? null, self::ISSUERS, true)
            && (int) ($claims['exp'] ?? 0) > $now - 30
            && (int) ($claims['iat'] ?? $now) <= $now + 300
            && ($claims['email_verified'] ?? false) === true
            && ! empty($claims['sub'])
            && ! empty($claims['email']);

        return $valid ? ['sub' => (string) $claims['sub'], 'email' => mb_strtolower((string) $claims['email']), 'name' => (string) ($claims['name'] ?? '')] : null;
    }

    /**
     * @return list<array{kid: string, n: string, e: string}>
     */
    private function keys(): array
    {
        return Cache::remember('google-jwks', now()->addHours(6), function () {
            try {
                return Http::timeout(5)->get(self::JWKS_URL)->throw()->json('keys', []);
            } catch (Throwable) {
                return [];
            }
        });
    }

    private function b64(string $value): string
    {
        return (string) base64_decode(strtr($value, '-_', '+/').str_repeat('=', (4 - strlen($value) % 4) % 4), true);
    }

    /**
     * Susun kunci publik RSA (SubjectPublicKeyInfo, DER → PEM) dari modulus & eksponen JWK.
     */
    private function pemFromJwk(string $n, string $e): string
    {
        $rsaKey = $this->derInteger($this->b64($n)).$this->derInteger($this->b64($e));
        $rsaKey = "\x30".$this->len(strlen($rsaKey)).$rsaKey;
        $bitString = "\x03".$this->len(strlen($rsaKey) + 1)."\x00".$rsaKey;
        $algorithm = "\x30\x0D\x06\x09\x2A\x86\x48\x86\xF7\x0D\x01\x01\x01\x05\x00";
        $spki = "\x30".$this->len(strlen($algorithm.$bitString)).$algorithm.$bitString;

        return "-----BEGIN PUBLIC KEY-----\n".chunk_split(base64_encode($spki), 64, "\n")."-----END PUBLIC KEY-----\n";
    }

    /**
     * INTEGER DER tak bertanda: tambahkan 0x00 bila bit tertinggi 1.
     */
    private function derInteger(string $bytes): string
    {
        if (ord($bytes[0]) > 0x7F) {
            $bytes = "\x00".$bytes;
        }

        return "\x02".$this->len(strlen($bytes)).$bytes;
    }

    private function len(int $length): string
    {
        if ($length < 0x80) {
            return chr($length);
        }
        $bytes = ltrim(pack('N', $length), "\x00");

        return chr(0x80 | strlen($bytes)).$bytes;
    }
}
