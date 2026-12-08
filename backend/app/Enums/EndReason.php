<?php

namespace App\Enums;

enum EndReason: string
{
    case Submit = 'submit';
    case Timeout = 'timeout';
    case PauseExpired = 'pause-expired';
}
