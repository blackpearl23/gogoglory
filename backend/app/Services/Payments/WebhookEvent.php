<?php

namespace App\Services\Payments;

final readonly class WebhookEvent
{
    public const PAID = 'paid';

    public const FAILED = 'failed';

    public const EXPIRED = 'expired';

    public function __construct(
        public string $providerRef,
        public string $status,
        public int $amount,
    ) {}
}
