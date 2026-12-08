<?php

namespace App\Http\Resources\Admin;

use App\Models\AdminAuditLog;
use App\Models\User;
use App\Models\UserDevice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin User
 */
class UserResource extends JsonResource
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
            'premiumUntil' => $this->premium_until?->toIso8601ZuluString(),
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'devices' => $this->devices->map(fn (UserDevice $device) => [
                'id' => $device->device_id,
                'name' => $device->name,
                'lastActive' => $device->last_active_at->toIso8601ZuluString(),
                'active' => $device->isActive(),
            ])->all(),
            'attempts' => (int) $this->attempts_count,
            'suspended' => $this->isSuspended(),
            'authProviders' => $this->authProviders(),
            'deletionRequestedAt' => $this->anonymized_at ? null : $this->deletion_requested_at?->toIso8601ZuluString(),
            'audit' => $this->whenLoaded('auditLogs', fn () => $this->auditLogs->map(fn (AdminAuditLog $log) => [
                'at' => $log->created_at->toIso8601ZuluString(),
                'by' => $log->admin?->name ?? '-',
                'action' => $log->action,
                'note' => $log->note,
            ])->all(), []),
        ];
    }
}
