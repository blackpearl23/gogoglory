<?php

namespace App\Services\Account;

use App\Models\AdminAuditLog;
use App\Models\Bookmark;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\Auth\DeviceSessionService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Hapus akun (PRD F5): permintaan → masa tenggang 7 hari → anonimisasi.
 * Data pribadi dihapus; attempt & transaksi tetap ada dengan referensi ke akun anonim
 * agar statistik soal dan pembukuan tetap benar. Email boleh dipakai mendaftar lagi.
 */
class AccountDeletionService
{
    public function __construct(private readonly DeviceSessionService $sessions) {}

    public function request(User $user): void
    {
        DB::transaction(function () use ($user) {
            $user->forceFill(['deletion_requested_at' => now()])->save();
            $this->sessions->revokeAll($user);
        });
    }

    public function cancel(User $user): void
    {
        $user->forceFill(['deletion_requested_at' => null])->save();
    }

    public function anonymize(User $user, ?User $admin = null, ?string $note = null): void
    {
        DB::transaction(function () use ($user, $admin, $note) {
            if ($admin) {
                AdminAuditLog::query()->create(['admin_id' => $admin->id, 'user_id' => $user->id, 'action' => 'purge', 'note' => (string) $note]);
            }

            PaymentTransaction::query()->where('user_id', $user->id)->whereNotNull('proof_path')->get()
                ->each(function (PaymentTransaction $tx) {
                    Storage::disk('local')->delete($tx->proof_path);
                    $tx->forceFill(['proof_path' => null])->save();
                });

            $this->sessions->revokeAll($user);
            $user->devices()->delete();
            Bookmark::query()->where('user_id', $user->id)->delete();
            $user->questionReports()->update(['message' => '']);

            $user->forceFill([
                'name' => 'Akun terhapus',
                'email' => "deleted-{$user->id}@deleted.invalid",
                'password' => null,
                'google_sub' => null,
                'premium_until' => null,
                'remember_token' => null,
                'anonymized_at' => now(),
            ])->save();
        });
    }

    /**
     * Job harian: anonimkan akun yang sudah melewati masa tenggang.
     */
    public function purgeDue(): int
    {
        $cutoff = now()->subDays((int) config('gogoglory.deletion_grace_days'));
        $users = User::query()->whereNotNull('deletion_requested_at')->whereNull('anonymized_at')->where('deletion_requested_at', '<=', $cutoff)->get();
        $users->each(fn (User $user) => $this->anonymize($user));

        return $users->count();
    }
}
