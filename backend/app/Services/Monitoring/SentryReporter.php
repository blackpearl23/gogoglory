<?php

namespace App\Services\Monitoring;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

/**
 * Kirim exception ke Sentry lewat envelope API (tanpa SDK). Aktif bila SENTRY_DSN di-set.
 * Privasi: hanya ID pengguna, method, pola route, dan status; body request/header tidak dikirim.
 */
class SentryReporter
{
    public function __construct(private readonly ?string $dsn, private readonly string $environment, private readonly ?string $release) {}

    public function enabled(): bool
    {
        return (bool) $this->dsn;
    }

    public function report(Throwable $e): void
    {
        if (! $this->dsn || ! preg_match('#^https://([^@]+)@([^/]+)/(.+)$#', $this->dsn, $m)) {
            return;
        }
        [, $key, $host, $project] = $m;
        $request = app()->runningInConsole() ? null : request();
        $eventId = str_replace('-', '', (string) Str::uuid());

        $event = [
            'event_id' => $eventId,
            'timestamp' => microtime(true),
            'platform' => 'php',
            'level' => 'error',
            'environment' => $this->environment,
            'release' => $this->release,
            'server_name' => gethostname() ?: null,
            'user' => $request?->user() ? ['id' => (string) $request->user()->id] : null,
            'request' => $request ? ['method' => $request->method(), 'url' => $request->route()?->uri() ?? $request->path()] : null,
            'exception' => ['values' => [[
                'type' => $e::class,
                'value' => Str::limit($e->getMessage(), 500),
                'stacktrace' => ['frames' => array_reverse(array_map(fn (array $f) => [
                    'filename' => isset($f['file']) ? str_replace(base_path().DIRECTORY_SEPARATOR, '', $f['file']) : '?',
                    'lineno' => $f['line'] ?? 0,
                    'function' => ($f['class'] ?? '').($f['type'] ?? '').($f['function'] ?? ''),
                ], array_slice($e->getTrace(), 0, 30)))],
            ]]],
        ];

        $body = json_encode(['event_id' => $eventId, 'sent_at' => now()->toIso8601ZuluString()])."\n".json_encode(['type' => 'event'])."\n".json_encode(array_filter($event));

        try {
            Http::timeout(2)->withBody($body, 'application/x-sentry-envelope')
                ->post("https://{$host}/api/{$project}/envelope/?sentry_key={$key}&sentry_version=7");
        } catch (Throwable) {
            // Pelapor error tidak boleh ikut menggagalkan request.
        }
    }
}
