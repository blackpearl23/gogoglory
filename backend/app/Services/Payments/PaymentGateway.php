<?php

namespace App\Services\Payments;

use App\Models\PaymentTransaction;
use Illuminate\Http\Request;

/**
 * Kontrak gateway QRIS. Gateway asli (Midtrans, Xendit, dll.) cukup mengimplementasikan ini
 * lalu didaftarkan di AppServiceProvider berdasarkan config('gogoglory.payment.driver').
 */
interface PaymentGateway
{
    public function name(): string;

    /**
     * Buat tagihan QRIS dinamis untuk transaksi.
     */
    public function createCharge(PaymentTransaction $transaction): QrisCharge;

    /**
     * Verifikasi keaslian webhook (signature) lalu terjemahkan menjadi event standar.
     *
     * @throws InvalidWebhookSignature
     */
    public function parseWebhook(Request $request): WebhookEvent;
}
