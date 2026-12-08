<?php

namespace App\Providers;

use App\Models\User;
use App\Services\Auth\GoogleJwksVerifier;
use App\Services\Auth\GoogleTokenVerifier;
use App\Services\Monitoring\SentryReporter;
use App\Services\Payments\MockQrisGateway;
use App\Services\Payments\PaymentGateway;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use InvalidArgumentException;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, function (): PaymentGateway {
            $driver = config('gogoglory.payment.driver');

            return match ($driver) {
                'mock' => new MockQrisGateway((string) config('gogoglory.payment.webhook_secret')),
                default => throw new InvalidArgumentException("Payment driver [{$driver}] belum didukung."),
            };
        });

        $this->app->singleton(GoogleTokenVerifier::class, fn () => new GoogleJwksVerifier(config('services.google.client_id')));
        $this->app->singleton(SentryReporter::class, fn () => new SentryReporter(
            config('services.sentry.dsn'),
            (string) config('services.sentry.environment'),
            config('services.sentry.release'),
        ));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Respons API mengikuti kontrak frontend apa adanya (tanpa pembungkus "data").
        JsonResource::withoutWrapping();

        // Tautan reset password menuju halaman frontend (SPA), bukan route web Laravel.
        ResetPassword::createUrlUsing(function (User $user, string $token): string {
            $frontend = rtrim(explode(',', (string) config('app.frontend_url'))[0], '/');

            return $frontend.'/reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]);
        });

        RateLimiter::for('auth', fn (Request $request) => [
            Limit::perMinute(10)->by('email:'.mb_strtolower((string) $request->input('email')).'|'.$request->ip()),
            Limit::perMinute(30)->by('ip:'.$request->ip()),
        ]);

        RateLimiter::for('autosave', fn (Request $request) => Limit::perMinute(120)->by('user:'.$request->user()?->id));

        // PRD F7: 10 percobaan login Google per menit per IP.
        RateLimiter::for('google', fn (Request $request) => Limit::perMinute(10)->by('google:'.$request->ip()));

        // PRD F6: analitik dibatasi per anon_id dan per IP.
        RateLimiter::for('analytics', fn (Request $request) => [
            Limit::perMinute(30)->by('anon:'.$request->input('events.0.anonId').'|'.$request->ip()),
            Limit::perMinute(120)->by('ip:'.$request->ip()),
        ]);
    }
}
