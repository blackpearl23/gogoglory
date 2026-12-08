<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentResource;
use App\Models\PaymentTransaction;
use App\Models\PremiumPlan;
use App\Services\Payments\MockQrisGateway;
use App\Services\Payments\PaymentGateway;
use App\Services\Payments\PaymentService;
use App\Services\Payments\WebhookEvent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class PaymentController extends Controller
{
    public function __construct(private readonly PaymentService $payments) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->payments->expireDue();

        return PaymentResource::collection($request->user()->transactions()->latest()->orderByDesc('id')->get());
    }

    public function store(Request $request): PaymentResource
    {
        $data = $request->validate(['planId' => ['required', 'string', 'max:40']], ['planId.required' => 'Pilih paket Premium.']);
        $plan = PremiumPlan::query()->purchasable()->find($data['planId']) ?? throw ApiException::validation('Pilih paket Premium.');

        return new PaymentResource($this->payments->createForPremium($request->user(), $plan));
    }

    public function show(Request $request, PaymentTransaction $payment): PaymentResource
    {
        $this->authorizeOwner($request, $payment);
        $this->payments->expireIfDue($payment);

        return new PaymentResource($payment);
    }

    public function proof(Request $request, PaymentTransaction $payment): PaymentResource
    {
        $this->authorizeOwner($request, $payment);
        $request->validate([
            'proof' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:2048'],
        ], ['proof.required' => 'Unggah bukti pembayaran.', 'proof.image' => 'Bukti harus berupa gambar.', 'proof.max' => 'Ukuran bukti maksimal 2 MB.']);

        return new PaymentResource($this->payments->submitProof($payment, $request->file('proof'), $request->user()));
    }

    /**
     * HANYA untuk driver mock di luar produksi: mensimulasikan webhook gateway
     * melalui jalur verifikasi signature yang sama dengan webhook sungguhan.
     */
    public function simulateCallback(Request $request, PaymentTransaction $payment, PaymentGateway $gateway): PaymentResource
    {
        $this->authorizeOwner($request, $payment);

        if (! $gateway instanceof MockQrisGateway || ! config('gogoglory.payment.allow_simulation')) {
            throw ApiException::notFound();
        }

        $data = $request->validate(['result' => ['required', Rule::in(['success', 'failed'])]]);
        $status = $data['result'] === 'success' ? WebhookEvent::PAID : WebhookEvent::FAILED;
        $signed = $gateway->signedPayload((string) $payment->provider_ref, $status, $payment->amount);

        $webhook = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_X_SIGNATURE' => $signed['signature']], content: $signed['body']);

        return new PaymentResource($this->payments->applyWebhook($gateway->parseWebhook($webhook)));
    }

    private function authorizeOwner(Request $request, PaymentTransaction $payment): void
    {
        if ($payment->user_id !== $request->user()->id) {
            throw ApiException::notFound('Pembayaran tidak ditemukan.');
        }
    }
}
