<?php

namespace App\Enums;

enum AttemptStatus: string
{
    case InProgress = 'in_progress';
    case Paused = 'paused';
    case Submitted = 'submitted';
}
