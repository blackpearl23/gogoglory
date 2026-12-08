<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
class MeResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role->value,
            'premium' => [
                'active' => $this->isPremium(),
                'until' => $this->premium_until?->toIso8601ZuluString(),
            ],
            'dailyTarget' => $this->daily_target,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'authProviders' => $this->authProviders(),
            'needsConsent' => $this->needsConsent(),
            'deletionScheduledAt' => $this->deletionScheduledAt()?->toIso8601ZuluString(),
            // Laporan soal yang sudah ditindaklanjuti admin dan belum dibaca (badge menu Akun).
            'unseenReports' => $this->questionReports()->whereNotNull('closed_at')
                ->where(fn ($query) => $query->whereNull('seen_by_user_at')->orWhereColumn('seen_by_user_at', '<', 'closed_at'))
                ->count(),
        ];
    }
}
