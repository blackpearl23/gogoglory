<?php

namespace App\Http\Resources;

use App\Models\PaymentTransaction;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin PaymentTransaction
 */
class PaymentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'planId' => $this->plan_id,
            'planName' => $this->plan_name ?? 'Premium',
            'durationDays' => $this->durationDays(),
            'amount' => $this->amount,
            'status' => $this->status->value,
            'qrisString' => $this->qris_string,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
            'expiresAt' => $this->expires_at->toIso8601ZuluString(),
            'paidAt' => $this->paid_at?->toIso8601ZuluString(),
        ];
    }
}
