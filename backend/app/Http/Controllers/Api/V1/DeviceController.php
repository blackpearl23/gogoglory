<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\DeviceResource;
use App\Services\Auth\DeviceSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class DeviceController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return DeviceResource::collection(
            $request->user()->devices()->active()->orderByDesc('last_active_at')->get(),
        );
    }

    public function destroy(Request $request, string $deviceId, DeviceSessionService $sessions): JsonResponse
    {
        $request->user()->devices()->where('device_id', $deviceId)->firstOrFail();
        $sessions->revoke($request->user(), $deviceId);

        return response()->json(['ok' => true]);
    }
}
