<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Catat durasi setiap request API (PRD F6: p95 < 500 ms, autosave p95 < 1 dtk) ke channel "performance".
 * Hanya method, pola route, status, dan durasi; tanpa body atau identitas pengguna selain ID.
 */
class LogRequestTiming
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $start = microtime(true);
        $response = $next($request);
        $ms = (int) round((microtime(true) - $start) * 1000);

        $response->headers->set('Server-Timing', "app;dur={$ms}");
        Log::channel('performance')->info('request', [
            'method' => $request->method(),
            'route' => $request->route()?->uri() ?? $request->path(),
            'status' => $response->getStatusCode(),
            'ms' => $ms,
            'user' => $request->user()?->id,
        ]);

        return $response;
    }
}
