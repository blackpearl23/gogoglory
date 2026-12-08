<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AnalyticsEvent;
use App\Models\AppSetting;
use App\Models\Faq;
use App\Models\LegalDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Endpoint publik: bantuan (F4), dokumen legal (F5), analitik & kesehatan (F6).
 */
class SupportController extends Controller
{
    public function info(): JsonResponse
    {
        return response()->json([
            'whatsapp' => AppSetting::get('support_whatsapp', (string) config('gogoglory.support.whatsapp')),
            'hours' => AppSetting::get('support_hours', (string) config('gogoglory.support.hours')),
            'faqs' => Faq::query()->where('active', true)->orderBy('sort_order')->get()->map->toContract()->all(),
        ]);
    }

    public function legal(string $type): JsonResponse
    {
        $doc = in_array($type, LegalDocument::TYPES, true) ? LegalDocument::current($type) : null;

        return $doc ? response()->json($doc->toContract()) : response()->json(['code' => 'NOT_FOUND', 'message' => 'Dokumen tidak ditemukan.'], 404);
    }

    /**
     * Batch event dari klien (maks 20). Hanya event klien yang diterima; props tanpa data pribadi.
     * Login tidak wajib; bila token Sanctum valid, event ditautkan ke user.
     */
    public function events(Request $request): JsonResponse
    {
        $data = $request->validate([
            'events' => ['required', 'array', 'max:20'],
            'events.*.name' => ['required', 'string', 'max:40'],
            'events.*.props' => ['nullable', 'array', 'max:10'],
            'events.*.path' => ['nullable', 'string', 'max:200'],
            'events.*.anonId' => ['nullable', 'string', 'max:64'],
        ], ['events.max' => 'Maksimal 20 event per kiriman.']);
        $userId = $request->user('sanctum')?->id;

        $rows = collect($data['events'])
            ->filter(fn (array $e) => in_array($e['name'], AnalyticsEvent::CLIENT_EVENTS, true))
            ->map(fn (array $e) => [
                'name' => $e['name'],
                'user_id' => $userId,
                'anon_id' => $e['anonId'] ?? null,
                'props' => json_encode(collect($e['props'] ?? [])
                    ->reject(fn ($v, $k) => preg_match('/email|name|nama|password|token/i', (string) $k) || ! is_scalar($v))
                    ->map(fn ($v) => is_string($v) ? mb_substr($v, 0, 100) : $v)
                    ->all()),
                'path' => (string) ($e['path'] ?? ''),
                'created_at' => now(),
            ])->values()->all();

        if ($rows !== []) {
            AnalyticsEvent::query()->insert($rows);
        }

        return response()->json(['ok' => true]);
    }

    /**
     * Untuk uptime monitor: 200 bila sehat, 503 bila database tidak terhubung. Tanpa data sensitif.
     */
    public function health(): JsonResponse
    {
        try {
            DB::select('select 1');

            return response()->json(['status' => 'ok', 'database' => 'ok']);
        } catch (Throwable $e) {
            Log::channel('stack')->error('Health check: database tidak terhubung', ['exception' => $e::class]);

            return response()->json(['status' => 'degraded', 'database' => 'down'], 503);
        }
    }
}
