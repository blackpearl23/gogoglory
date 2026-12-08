<?php

namespace App\Http\Resources;

use App\Models\UserDevice;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin UserDevice
 */
class DeviceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->device_id,
            'name' => $this->name,
            'lastActive' => $this->last_active_at->toIso8601ZuluString(),
            'active' => $this->isActive(),
            'current' => $this->device_id === $request->header('X-Device-Id'),
        ];
    }
}
