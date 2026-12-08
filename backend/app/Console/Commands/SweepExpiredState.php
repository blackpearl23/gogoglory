<?php

namespace App\Console\Commands;

use App\Services\Exam\AttemptService;
use App\Services\Payments\PaymentService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('gogoglory:sweep')]
#[Description('Akhiri attempt yang waktunya habis / dijeda melebihi batas sesi, dan tandai pembayaran kedaluwarsa')]
class SweepExpiredState extends Command
{
    public function handle(AttemptService $attempts, PaymentService $payments): int
    {
        $expiredAttempts = $attempts->sweepDue();
        $expiredPayments = $payments->expireDue();

        $this->info("Attempt diakhiri: {$expiredAttempts}; pembayaran kedaluwarsa: {$expiredPayments}.");

        return self::SUCCESS;
    }
}
