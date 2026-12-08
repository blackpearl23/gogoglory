<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\TransactionResource;
use App\Models\PaymentTransaction;
use App\Services\Payments\PaymentService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TransactionController extends Controller
{
    public function __construct(private readonly PaymentService $payments) {}

    public function index(): AnonymousResourceCollection
    {
        $this->payments->expireDue();

        return TransactionResource::collection(PaymentTransaction::query()->with('user')->latest()->orderByDesc('id')->get());
    }

    public function verify(Request $request, PaymentTransaction $transaction): TransactionResource
    {
        $note = $this->auditNote($request);

        return new TransactionResource($this->payments->verifyManually($transaction, $request->user(), $note)->load('user'));
    }

    public function cancel(Request $request, PaymentTransaction $transaction): TransactionResource
    {
        $note = $this->auditNote($request);

        return new TransactionResource($this->payments->cancel($transaction, $request->user(), $note)->load('user'));
    }

    public function note(Request $request, PaymentTransaction $transaction): TransactionResource
    {
        $transaction->addNote($request->user()->name, $this->auditNote($request));
        $transaction->save();

        return new TransactionResource($transaction->load('user'));
    }

    /**
     * Catatan wajib diisi untuk setiap tindakan manual (jejak audit).
     */
    private function auditNote(Request $request): string
    {
        return trim($request->validate(
            ['note' => ['required', 'string', 'max:1000']],
            ['note.required' => 'Catatan koreksi wajib diisi untuk jejak audit.'],
        )['note']);
    }
}
