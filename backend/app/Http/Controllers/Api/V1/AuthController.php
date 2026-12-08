<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use App\Models\AnalyticsEvent;
use App\Models\User;
use App\Notifications\GoogleAccountNotice;
use App\Services\Auth\DeviceSessionService;
use App\Services\Auth\GoogleTokenVerifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;

class AuthController extends Controller
{
    public function __construct(private readonly DeviceSessionService $sessions) {}

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'min:3', 'max:60'],
            'email' => ['required', 'string', 'email', 'max:120', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:6', 'max:100'],
            'consent' => ['accepted'],
        ], [
            'name.min' => 'Nama akun minimal 3 karakter.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email sudah terdaftar. Silakan masuk.',
            'password.min' => 'Password minimal 6 karakter.',
            'consent.accepted' => 'Centang persetujuan Syarat & Ketentuan dan Kebijakan Privasi.',
        ]);

        $user = new User(['name' => $data['name'], 'email' => mb_strtolower($data['email']), 'password' => $data['password']]);
        $user->acceptCurrentLegal();
        $user->save();
        AnalyticsEvent::record('signup_completed', $user->id, ['method' => 'email']);

        return $this->issue($request, $user);
    }

    /**
     * Daftar/masuk dengan ID token Google (PRD F7). Akun dicari berdasarkan google_sub, bukan email.
     * Email yang sudah terdaftar dengan password TIDAK digabung otomatis (pendaftaran email tidak diverifikasi).
     */
    public function google(Request $request, GoogleTokenVerifier $verifier): JsonResponse
    {
        $data = $request->validate(['credential' => ['required', 'string', 'max:4096'], 'consent' => ['nullable', 'boolean']]);
        $claims = $verifier->verify($data['credential']) ?? throw new ApiException(401, 'INVALID_GOOGLE_TOKEN', 'Login Google gagal. Coba lagi.');

        $user = User::query()->where('google_sub', $claims['sub'])->first();
        $isNew = false;
        if (! $user) {
            if (User::query()->where('email', $claims['email'])->exists()) {
                throw ApiException::conflict('EMAIL_EXISTS_PASSWORD', 'Email ini sudah terdaftar. Masuk dengan password dulu, lalu hubungkan Google di menu Akun.');
            }
            $user = new User(['name' => mb_substr($claims['name'] !== '' ? $claims['name'] : strtok($claims['email'], '@'), 0, 60), 'email' => $claims['email'], 'google_sub' => $claims['sub']]);
            $user->email_verified_at = now();
            // Tanpa centang di halaman daftar: modal persetujuan muncul setelah masuk.
            if ($data['consent'] ?? false) {
                $user->acceptCurrentLegal();
            }
            $user->save();
            $isNew = true;
            AnalyticsEvent::record('signup_completed', $user->id, ['method' => 'google']);
        }
        if ($user->isSuspended()) {
            throw new ApiException(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.');
        }

        $response = $this->issue($request, $user);

        return $response->setData([...(array) $response->getData(true), 'isNewUser' => $isNew]);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()->where('email', mb_strtolower($data['email']))->first();

        if (! $user || ! $user->hasPassword() || ! Hash::check($data['password'], $user->password)) {
            throw new ApiException(401, 'INVALID_CREDENTIALS', 'Email atau password salah.');
        }
        if ($user->isSuspended()) {
            throw new ApiException(403, 'SUSPENDED', 'Akun dinonaktifkan. Hubungi admin.');
        }

        return $this->issue($request, $user);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->sessions->revoke($request->user(), (string) $request->header('X-Device-Id'));

        return response()->json(['ok' => true]);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => ['required', 'email']]);

        // Respons selalu sama agar tidak membocorkan email mana yang terdaftar.
        $email = mb_strtolower((string) $request->input('email'));
        $user = User::query()->where('email', $email)->first();
        if ($user && ! $user->hasPassword()) {
            // Akun Google tidak punya password: kirim pemberitahuan lewat email, bukan tautan reset.
            $user->notify(new GoogleAccountNotice);
        } else {
            Password::sendResetLink(['email' => $email]);
        }

        return response()->json(['ok' => true]);
    }

    /**
     * Setel password baru dengan token sekali pakai dari email (berlaku 60 menit, config auth.passwords).
     * Semua sesi perangkat dicabut agar siapa pun yang memegang sesi lama ikut keluar.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:6', 'max:100'],
        ], ['password.min' => 'Password minimal 6 karakter.']);

        $status = Password::reset(
            ['email' => mb_strtolower($data['email']), 'token' => $data['token'], 'password' => $data['password']],
            function (User $user, string $password): void {
                $user->forceFill(['password' => $password])->save();
                $this->sessions->revokeAll($user);
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ApiException::validation('Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru.');
        }

        return response()->json(['ok' => true]);
    }

    private function issue(Request $request, User $user): JsonResponse
    {
        $deviceId = $this->deviceId($request);
        $token = $this->sessions->open($user, $deviceId, $request->userAgent());

        return response()->json(['token' => $token, 'user' => new MeResource($user->refresh())]);
    }

    private function deviceId(Request $request): string
    {
        $deviceId = (string) $request->header('X-Device-Id');

        if (! preg_match('/^[A-Za-z0-9-]{8,64}$/', $deviceId)) {
            throw ApiException::validation('Header X-Device-Id tidak valid.');
        }

        return $deviceId;
    }
}
