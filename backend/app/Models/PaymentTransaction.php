<?php

namespace App\Models;

use App\Enums\TransactionStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property TransactionStatus $status
 * @property Carbon $expires_at
 * @property Carbon|null $paid_at
 * @property list<array{at: string, by: string, text: string}> $notes
 */
#[Fillable(['id', 'user_id', 'plan_id', 'plan_name', 'duration_days', 'amount', 'status', 'provider', 'provider_ref', 'qris_string', 'expires_at', 'paid_at', 'proof_path', 'notes'])]
class PaymentTransaction extends Model
{
    /**
     * Lama akses yang dibeli (salinan dari paket saat transaksi dibuat; transaksi lama: konfigurasi default).
     */
    public function durationDays(): int
    {
        return (int) ($this->duration_days ?: config('gogoglory.premium.days'));
    }

    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => TransactionStatus::class,
            'amount' => 'integer',
            'expires_at' => 'datetime',
            'paid_at' => 'datetime',
            'notes' => 'array',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function addNote(string $by, string $text): void
    {
        $this->notes = [...$this->notes, ['at' => now()->toIso8601ZuluString(), 'by' => $by, 'text' => $text]];
    }
}
