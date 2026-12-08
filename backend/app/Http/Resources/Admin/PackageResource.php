<?php

namespace App\Http\Resources\Admin;

use App\Models\Package;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Package
 */
class PackageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'kind' => $this->kind,
            'questionIds' => $this->question_ids,
            'durationMin' => $this->duration_min,
            'premium' => $this->is_premium,
            'active' => $this->is_active,
        ];
    }
}
