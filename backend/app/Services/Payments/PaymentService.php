<?php

namespace App\Services\Payments;

use App\Enums\TransactionStatus;
use App\Exceptions\ApiException;
use App\Models\AnalyticsEvent;
use App\Models\PaymentTransaction;
use App\Models\PremiumPlan;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function __construct(private readonly PaymentGateway $gateway) {}

    /**
     * Buat (atau pakai ulang) tagihan QRIS yang masih menunggu pembayaran.
     */
    public function createForPremium(User $user, PremiumPlan $plan): PaymentTransaction
    {
        // Perpanjangan dibuka mulai N hari sebelum berakhir; masa baru ditambahkan setelah tanggal habis (User::grantPremium).
        $window = (int) config('gogoglory.premium.renewal_window_days');
        if ($user->isPremium() && $user->premium_until->isAfter(now()->addDays($window))) {
            throw ApiException::conflict('ALREADY_PREMIUM', "Akunmu sudah Premium. Perpanjangan bisa dilakukan mulai {$window} hari sebelum masa aktif berakhir.");
        }

        return DB::transaction(function () use ($user, $plan) {
            User::query()->whereKey($user->id)->lockForUpdate()->first();

            $pending = $user->transactions()
                ->where('status', TransactionStatus::Pending)
                ->where('expires_at', '>', now())
                ->latest()
                ->first();

            // Tagihan berjalan dipakai ulang bila paketnya sama; bila beda paket, tagihan lama dibatalkan.
            if ($pending && $pending->plan_id === $plan->id) {
                return $pending;
            }
            if ($pending) {
                $pending->status = TransactionStatus::Cancelled;
                $pending->addNote('Sistem', "Diganti tagihan paket {$plan->name}.");
                $pending->save();
            }

            // Nama, durasi & harga disalin: perubahan paket oleh admin tidak mengubah tagihan yang sudah dibuat.
            $transaction = new PaymentTransaction([
                'id' => 'GGG-'.now()->format('Ymd').'-'.Str::upper(Str::random(6)),
                'user_id' => $user->id,
                'plan_id' => $plan->id,
                'plan_name' => $plan->name,
                'duration_days' => $plan->duration_days,
                'amount' => $plan->price,
                'status' => TransactionStatus::Pending,
                'provider' => $this->gateway->name(),
                'qris_string' => '',
                'expires_at' => now()->addMinutes((int) config('gogoglory.payment.expiry_minutes')),
                'notes' => [],
            ]);

            $charge = $this->gateway->createCharge($transaction);
            $transaction->qris_string = $charge->qrisString;
            $transaction->provider_ref = $charge->providerRef;
            $transaction->save();
            AnalyticsEvent::record('payment_created', $user->id);

            return $transaction;
        });
    }

    /**
     * Terapkan event webhook terverifikasi. Idempoten: event ulang tidak mengaktifkan premium dua kali.
     */
    public function applyWebhook(WebhookEvent $event): PaymentTransaction
    {
        return DB::transaction(function () use ($event) {
            $transaction = PaymentTransaction::query()
                ->where('provider_ref', $event->providerRef)
                ->lockForUpdate()
                ->first() ?? throw ApiException::notFound('Transaksi tidak ditemukan.');

            if ($transaction->status->isPaid()) {
                return $transaction;
            }

            if ($event->status === WebhookEvent::PAID) {
                if ($event->amount !== $transaction->amount) {
                    $transaction->addNote('Sistem', "Nominal webhook {$event->amount} tidak cocok; butuh verifikasi manual.");
                    $transaction->status = TransactionStatus::AwaitingManualVerification;
                    $transaction->save();

                    return $transaction;
                }

                $transaction->status = TransactionStatus::Paid;
                $transaction->paid_at = now();
                $transaction->save();
                $transaction->user->grantPremium($transaction->durationDays());
                AnalyticsEvent::record('payment_paid', $transaction->user_id, ['via' => 'callback']);

                return $transaction;
            }

            if ($transaction->status === TransactionStatus::Pending) {
                $transaction->status = $event->status === WebhookEvent::EXPIRED ? TransactionStatus::Expired : TransactionStatus::Failed;
                $transaction->save();
            }

            return $transaction;
        });
    }

    public function submitProof(PaymentTransaction $transaction, UploadedFile $proof, User $user): PaymentTransaction
    {
        $this->expireIfDue($transaction);

        if (! $transaction->status->acceptsProof()) {
            throw ApiException::conflict('INVALID_STATE', 'Status transaksi tidak dapat diubah.');
        }

        // Disimpan di disk privat; nama file dibuat ulang oleh Laravel.
        $transaction->proof_path = $proof->store("payment-proofs/{$transaction->id}", 'local');
        $transaction->status = TransactionStatus::AwaitingManualVerification;
        $transaction->addNote($user->name, 'Pengguna mengunggah bukti pembayaran.');
        $transaction->save();

        return $transaction;
    }

    public function verifyManually(PaymentTransaction $transaction, User $admin, string $note): PaymentTransaction
    {
        return DB::transaction(function () use ($transaction, $admin, $note) {
            $locked = PaymentTransaction::query()->lockForUpdate()->findOrFail($transaction->id);

            if ($locked->status->isPaid()) {
                throw ApiException::conflict('INVALID_STATE', 'Transaksi sudah lunas.');
            }

            $locked->status = TransactionStatus::VerifiedByAdmin;
            $locked->paid_at = now();
            $locked->addNote($admin->name, $note);
            $locked->save();
            $locked->user->grantPremium($locked->durationDays());
            AnalyticsEvent::record('payment_paid', $locked->user_id, ['via' => 'manual']);

            return $locked;
        });
    }

    public function cancel(PaymentTransaction $transaction, User $admin, string $note): PaymentTransaction
    {
        if ($transaction->status->isPaid()) {
            throw ApiException::conflict('INVALID_STATE', 'Transaksi lunas tidak dapat dibatalkan.');
        }

        $transaction->status = TransactionStatus::Cancelled;
        $transaction->addNote($admin->name, $note);
        $transaction->save();

        return $transaction;
    }

    public function expireIfDue(PaymentTransaction $transaction): void
    {
        if ($transaction->status === TransactionStatus::Pending && $transaction->expires_at->isPast()) {
            $transaction->status = TransactionStatus::Expired;
            $transaction->save();
        }
    }

    public function expireDue(): int
    {
        return PaymentTransaction::query()
            ->where('status', TransactionStatus::Pending)
            ->where('expires_at', '<', now())
            ->update(['status' => TransactionStatus::Expired, 'updated_at' => now()]);
    }
}
