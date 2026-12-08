<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Artisan;

/**
 * Endpoint khusus pengembangan lokal (Panel Demo frontend). Route-nya hanya terdaftar di APP_ENV=local.
 */
class DevController extends Controller
{
    public function reset(): JsonResponse
    {
        Artisan::call('migrate:fresh', ['--seed' => true, '--force' => true]);

        return response()->json(['ok' => true]);
    }
}
