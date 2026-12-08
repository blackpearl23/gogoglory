<?php

namespace App\Services\Payments;

use App\Models\PaymentTransaction;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Gateway tiruan selama gateway asli belum dipilih.
 * Webhook-nya tetap ditandatangani HMAC-SHA256 agar alur verifikasi sama persis dengan produksi.
 */
class MockQrisGateway implements PaymentGateway
{
    public function __construct(private readonly string $webhookSecret) {}

    public function name(): string
    {
        return 'mock';
    }

    public function createCharge(PaymentTransaction $transaction): QrisCharge
    {
        $reference = 'MOCK-'.Str::upper(Str::random(12));
        // String QRIS tiruan (bukan EMVCo valid) — hanya untuk tampilan.
        $qris = "00020101021226670016ID.GOGOGLORY.WWW0118{$transaction->id}5204829953033605405{$transaction->amount}5802ID5909GOGOGLORY6007JAKARTA6304DEMO";

        return new QrisCharge($qris, $reference);
    }

    public function parseWebhook(Request $request): WebhookEvent
    {
        $expected = hash_hmac('sha256', $request->getContent(), $this->webhookSecret);

        if ($this->webhookSecret === '' || ! hash_equals($expected, (string) $request->header('X-Signature'))) {
            throw new InvalidWebhookSignature;
        }

        return new WebhookEvent(
            providerRef: (string) $request->json('reference'),
            status: (string) $request->json('status'),
            amount: (int) $request->json('amount'),
        );
    }

    /**
     * Payload + signature untuk simulasi callback (dipakai endpoint simulasi & tes).
     *
     * @return array{body: string, signature: string}
     */
    public function signedPayload(string $reference, string $status, int $amount): array
    {
        $body = json_encode(['reference' => $reference, 'status' => $status, 'amount' => $amount], JSON_THROW_ON_ERROR);

        return ['body' => $body, 'signature' => hash_hmac('sha256', $body, $this->webhookSecret)];
    }
}
