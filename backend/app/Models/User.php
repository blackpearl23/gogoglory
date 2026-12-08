<?php

namespace App\Models;

use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property Carbon|null $premium_until
 * @property Carbon|null $suspended_at
 * @property Carbon|null $deletion_requested_at
 * @property Carbon|null $anonymized_at
 */
#[Fillable(['name', 'email', 'password', 'daily_target', 'google_sub', 'terms_version', 'privacy_version', 'consented_at'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'premium_until' => 'datetime',
            'suspended_at' => 'datetime',
            'daily_target' => 'integer',
            'terms_version' => 'integer',
            'privacy_version' => 'integer',
            'consented_at' => 'datetime',
            'deletion_requested_at' => 'datetime',
            'anonymized_at' => 'datetime',
        ];
    }

    /**
     * @return HasMany<UserDevice, $this>
     */
    public function devices(): HasMany
    {
        return $this->hasMany(UserDevice::class);
    }

    /**
     * @return HasMany<Attempt, $this>
     */
    public function attempts(): HasMany
    {
        return $this->hasMany(Attempt::class);
    }

    /**
     * Jejak audit tindakan admin terhadap akun ini.
     *
     * @return HasMany<AdminAuditLog, $this>
     */
    public function auditLogs(): HasMany
    {
        return $this->hasMany(AdminAuditLog::class, 'user_id');
    }

    /**
     * @return HasMany<PaymentTransaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class);
    }

    /**
     * @return HasMany<Bookmark, $this>
     */
    public function bookmarks(): HasMany
    {
        return $this->hasMany(Bookmark::class);
    }

    /**
     * @return HasMany<QuestionReport, $this>
     */
    public function questionReports(): HasMany
    {
        return $this->hasMany(QuestionReport::class);
    }

    public function hasPassword(): bool
    {
        return $this->password !== null && $this->password !== '';
    }

    /**
     * @return list<string>
     */
    public function authProviders(): array
    {
        return array_values(array_filter([$this->hasPassword() ? 'password' : null, $this->google_sub ? 'google' : null]));
    }

    /**
     * Peserta wajib menyetujui versi Syarat/Privasi terbaru (admin dikecualikan).
     */
    public function needsConsent(): bool
    {
        return ! $this->isAdmin()
            && ($this->terms_version < LegalDocument::currentVersion('terms') || $this->privacy_version < LegalDocument::currentVersion('privacy'));
    }

    /**
     * Setujui versi dokumen legal yang berlaku saat ini (belum disimpan).
     */
    public function acceptCurrentLegal(): void
    {
        $this->forceFill([
            'terms_version' => LegalDocument::currentVersion('terms'),
            'privacy_version' => LegalDocument::currentVersion('privacy'),
            'consented_at' => now(),
        ]);
    }

    public function deletionScheduledAt(): ?Carbon
    {
        return $this->deletion_requested_at?->copy()->addDays((int) config('gogoglory.deletion_grace_days'));
    }

    public function isAdmin(): bool
    {
        return $this->role === UserRole::Admin;
    }

    public function isPremium(): bool
    {
        return $this->premium_until !== null && $this->premium_until->isFuture();
    }

    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }

    /**
     * Aktifkan atau perpanjang premium. Bila masih aktif, perpanjangan dihitung dari masa berlaku saat ini.
     */
    public function grantPremium(int $days): void
    {
        $base = $this->isPremium() ? $this->premium_until : now();
        $this->premium_until = $base->copy()->addDays($days);
        $this->save();
    }
}
