<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use App\Models\User;
use App\Services\Account\AccountDeletionService;
use App\Services\Auth\GoogleTokenVerifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

/**
 * Persetujuan kebijakan, hapus akun (PRD F5), dan metode masuk Google/password (PRD F7).
 */
class AccountController extends Controller
{
    public function __construct(
        private readonly AccountDeletionService $deletion,
        private readonly GoogleTokenVerifier $google,
    ) {}

    public function consent(Request $request): MeResource
    {
        $user = $request->user();
        $user->acceptCurrentLegal();
        $user->save();

        return new MeResource($user);
    }

    public function requestDeletion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'confirm' => ['required', 'string'],
            'password' => ['nullable', 'string'],
            'googleCredential' => ['nullable', 'string'],
        ]);
        $user = $request->user();

        if (trim($data['confirm']) !== 'HAPUS') {
            throw ApiException::validation('Ketik HAPUS untuk konfirmasi.');
        }
        if ($user->isAdmin()) {
            throw ApiException::validation('Akun admin tidak dapat dihapus dari sini.');
        }
        // Konfirmasi ulang identitas: password, atau login ulang Google untuk akun tanpa password.
        if ($user->hasPassword()) {
            if (! Hash::check((string) ($data['password'] ?? ''), $user->password)) {
                throw ApiException::validation('Password salah.');
            }
        } elseif (($this->google->verify((string) ($data['googleCredential'] ?? ''))['sub'] ?? null) !== $user->google_sub) {
            throw ApiException::validation('Konfirmasi ulang dengan akun Google yang sama.');
        }

        $this->deletion->request($user);

        return response()->json(['ok' => true, 'deletionScheduledAt' => $user->deletionScheduledAt()?->toIso8601ZuluString()]);
    }

    public function cancelDeletion(Request $request): MeResource
    {
        $this->deletion->cancel($request->user());

        return new MeResource($request->user());
    }

    public function linkGoogle(Request $request): MeResource
    {
        $data = $request->validate(['credential' => ['required', 'string'], 'password' => ['required', 'string']], ['password.required' => 'Password saat ini salah.']);
        $user = $request->user();
        if (! $user->hasPassword() || ! Hash::check($data['password'], $user->password)) {
            throw ApiException::validation('Password saat ini salah.');
        }
        $claims = $this->google->verify($data['credential']) ?? throw new ApiException(401, 'INVALID_GOOGLE_TOKEN', 'Login Google gagal. Coba lagi.');
        if (User::query()->where('google_sub', $claims['sub'])->whereKeyNot($user->id)->exists()) {
            throw ApiException::conflict('GOOGLE_IN_USE', 'Akun Google ini sudah terhubung ke akun GoGoGlory lain.');
        }
        $user->forceFill(['google_sub' => $claims['sub']])->save();

        return new MeResource($user);
    }

    public function unlinkGoogle(Request $request): MeResource
    {
        $user = $request->user();
        if (! $user->hasPassword()) {
            throw ApiException::conflict('PASSWORD_REQUIRED', 'Buat password dulu sebelum memutus Google, agar akunmu tidak terkunci.');
        }
        $user->forceFill(['google_sub' => null])->save();

        return new MeResource($user);
    }

    public function createPassword(Request $request): MeResource
    {
        $data = $request->validate(['password' => ['required', 'string', 'min:6', 'max:100']], ['password.min' => 'Password minimal 6 karakter.']);
        $user = $request->user();
        if ($user->hasPassword()) {
            throw ApiException::conflict('HAS_PASSWORD', 'Akun ini sudah punya password. Gunakan Lupa password untuk menggantinya.');
        }
        $user->forceFill(['password' => $data['password']])->save();

        return new MeResource($user);
    }
}
