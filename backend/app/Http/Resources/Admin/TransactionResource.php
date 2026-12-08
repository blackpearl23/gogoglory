<?php

namespace App\Http\Resources\Admin;

use App\Http\Resources\PaymentResource;
use App\Models\PaymentTransaction;
use Illuminate\Http\Request;

/**
 * @mixin PaymentTransaction
 */
class TransactionResource extends PaymentResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'userId' => (string) $this->user_id,
            'userName' => $this->user->name,
            'userEmail' => $this->user->email,
            'proof' => $this->proof_path ? basename($this->proof_path) : null,
            'notes' => $this->notes,
        ];
    }
}
