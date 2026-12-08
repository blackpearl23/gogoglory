<?php

namespace App\Enums;

enum TransactionStatus: string
{
    case Pending = 'Menunggu pembayaran';
    case Paid = 'Berhasil';
    case Failed = 'Gagal';
    case Expired = 'Kedaluwarsa';
    case AwaitingManualVerification = 'Menunggu verifikasi manual';
    case VerifiedByAdmin = 'Diverifikasi admin';
    case Cancelled = 'Dibatalkan';

    public function isPaid(): bool
    {
        return $this === self::Paid || $this === self::VerifiedByAdmin;
    }

    public function acceptsProof(): bool
    {
        return in_array($this, [self::Pending, self::Expired, self::Failed], true);
    }
}
