<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\UserResource;
use App\Models\AdminAuditLog;
use App\Models\User;
use App\Services\Auth\DeviceSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function __construct(private readonly DeviceSessionService $sessions) {}

    public function index(): AnonymousResourceCollection
    {
        return UserResource::collection(
            User::query()
                ->with(['devices', 'auditLogs' => fn ($query) => $query->with('admin:id,name')->latest()->limit(10)])
                ->withCount('attempts')
                ->latest()
                ->orderByDesc('id')
                ->get(),
        );
    }

    /**
     * Tindakan manual atas akun. Setiap tindakan wajib beralasan dan tercatat di jejak audit.
     */
    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', Rule::in(['grant-premium', 'revoke-premium', 'suspend', 'unsuspend'])],
            'note' => ['required', 'string', 'max:1000'],
        ], ['note.required' => 'Alasan wajib diisi untuk jejak audit.']);

        DB::transaction(function () use ($data, $user, $request) {
            match ($data['action']) {
                'grant-premium' => $user->grantPremium((int) config('gogoglory.premium.days')),
                'revoke-premium' => $user->forceFill(['premium_until' => null])->save(),
                'suspend' => $this->suspend($user),
                'unsuspend' => $user->forceFill(['suspended_at' => null])->save(),
            };
            $this->audit($request, $user, $data['action'], $data['note']);
        });

        return response()->json(['ok' => true]);
    }

    public function resetDevices(Request $request, User $user): JsonResponse
    {
        // Admin yang mereset dirinya sendiri tetap masuk di perangkat yang sedang dipakai.
        $keep = $user->is($request->user()) ? (string) $request->header('X-Device-Id') : null;
        $this->sessions->revokeAll($user, $keep);
        $this->audit($request, $user, 'reset-devices', 'Semua perangkat dikeluarkan.');

        return response()->json(['ok' => true]);
    }

    /**
     * Keluarkan satu perangkat pengguna (PRD 8.1).
     */
    public function revokeDevice(Request $request, User $user, string $deviceId): JsonResponse
    {
        $device = $user->devices()->where('device_id', $deviceId)->firstOrFail();
        $this->sessions->revoke($user, $deviceId);
        $this->audit($request, $user, 'revoke-device', "Perangkat \"{$device->name}\" dikeluarkan.");

        return response()->json(['ok' => true]);
    }

    private function suspend(User $user): void
    {
        if ($user->isAdmin()) {
            throw ApiException::validation('Akun admin tidak dapat dinonaktifkan.');
        }

        $user->forceFill(['suspended_at' => now()])->save();
        $this->sessions->revokeAll($user);
    }

    private function audit(Request $request, User $user, string $action, string $note): void
    {
        AdminAuditLog::create(['admin_id' => $request->user()->id, 'user_id' => $user->id, 'action' => $action, 'note' => trim($note)]);
    }
}
