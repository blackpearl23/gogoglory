<?php

namespace App\Services\Payments;

use App\Exceptions\ApiException;

class InvalidWebhookSignature extends ApiException
{
    public function __construct()
    {
        parent::__construct(401, 'INVALID_SIGNATURE', 'Signature webhook tidak valid.');
    }
}
