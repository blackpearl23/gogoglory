<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Payments\PaymentGateway;
use App\Services\Payments\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Webhook dari payment gateway. Tanpa auth pengguna — keaslian dijamin signature.
 */
class QrisWebhookController extends Controller
{
    public function __invoke(Request $request, PaymentGateway $gateway, PaymentService $payments): JsonResponse
    {
        $transaction = $payments->applyWebhook($gateway->parseWebhook($request));

        return response()->json(['ok' => true, 'status' => $transaction->status->value]);
    }
}
