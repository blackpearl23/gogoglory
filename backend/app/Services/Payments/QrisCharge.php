<?php

namespace App\Services\Payments;

final readonly class QrisCharge
{
    public function __construct(
        public string $qrisString,
        public string $providerRef,
    ) {}
}
