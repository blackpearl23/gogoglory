<?php

use App\Http\Middleware\EnsureAccountUsable;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureDeviceSession;
use App\Http\Middleware\LogRequestTiming;
use App\Services\Monitoring\SentryReporter;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'device' => EnsureDeviceSession::class,
            'admin' => EnsureAdmin::class,
            'account' => EnsureAccountUsable::class,
        ]);
        $middleware->api(append: [LogRequestTiming::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Error tak terduga ke Sentry (ApiException & validasi tidak dilaporkan: ShouldntReport / dontReport bawaan).
        $exceptions->report(function (Throwable $e) {
            app(SentryReporter::class)->report($e);
        });

        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        /** Semua error API memakai bentuk kontrak: {code, message, data?}. */
        $json = fn (int $status, string $code, string $message) => response()->json(['code' => $code, 'message' => $message], $status);

        $exceptions->render(fn (ValidationException $e, Request $request) => $request->is('api/*')
            ? $json(422, 'VALIDATION', collect($e->errors())->flatten()->first() ?? 'Data tidak valid.')
            : null);
        $exceptions->render(fn (AuthenticationException $e, Request $request) => $request->is('api/*')
            ? $json(401, 'UNAUTHENTICATED', 'Sesi berakhir. Silakan masuk kembali.')
            : null);
        $exceptions->render(fn (AuthorizationException|AccessDeniedHttpException $e, Request $request) => $request->is('api/*')
            ? $json(403, 'FORBIDDEN', 'Akses ditolak.')
            : null);
        $exceptions->render(fn (ModelNotFoundException|NotFoundHttpException $e, Request $request) => $request->is('api/*')
            ? $json(404, 'NOT_FOUND', 'Data tidak ditemukan.')
            : null);
        $exceptions->render(fn (ThrottleRequestsException $e, Request $request) => $request->is('api/*')
            ? $json(429, 'TOO_MANY_REQUESTS', 'Terlalu banyak percobaan. Coba lagi sebentar lagi.')
            : null);
        $exceptions->render(fn (HttpExceptionInterface $e, Request $request) => $request->is('api/*') && ! config('app.debug')
            ? $json($e->getStatusCode(), 'HTTP_ERROR', 'Permintaan tidak dapat diproses.')
            : null);
    })->create();
