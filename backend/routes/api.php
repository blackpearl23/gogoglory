<?php

use App\Http\Controllers\Api\V1\AccountController;
use App\Http\Controllers\Api\V1\Admin;
use App\Http\Controllers\Api\V1\AttemptController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DevController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\MaterialController;
use App\Http\Controllers\Api\V1\MeController;
use App\Http\Controllers\Api\V1\PackageController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\PracticeController;
use App\Http\Controllers\Api\V1\QrisWebhookController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\ReviewBankController;
use App\Http\Controllers\Api\V1\ScoringConfigController;
use App\Http\Controllers\Api\V1\SupportController;
use Illuminate\Support\Facades\Route;

/*
| Semua route di sini berprefiks /api/v1 (lihat bootstrap/app.php).
| Kontrak: README.md di root repo & src/contracts/types.ts di frontend.
*/

Route::middleware('throttle:auth')->prefix('auth')->group(function () {
    Route::post('register', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('reset-password', [AuthController::class, 'resetPassword']);
});
Route::post('auth/google', [AuthController::class, 'google'])->middleware('throttle:google');

// Publik: kesehatan (uptime monitor), bantuan, dokumen legal, analitik.
Route::get('health', [SupportController::class, 'health']);
Route::get('support/info', [SupportController::class, 'info']);
Route::get('plans', [Admin\PlanController::class, 'publicIndex']);
Route::get('legal/{type}', [SupportController::class, 'legal']);
Route::post('analytics/events', [SupportController::class, 'events'])->middleware('throttle:analytics');

// Webhook gateway: tanpa auth pengguna, keaslian dijamin signature.
Route::post('webhooks/qris', QrisWebhookController::class)->middleware('throttle:60,1');

Route::middleware(['auth:sanctum', 'device', 'account'])->group(function () {
    Route::post('auth/logout', [AuthController::class, 'logout']);

    Route::get('me', [MeController::class, 'show']);
    Route::patch('me', [MeController::class, 'update']);
    Route::get('me/devices', [DeviceController::class, 'index']);
    Route::delete('me/devices/{deviceId}', [DeviceController::class, 'destroy']);

    Route::post('me/consent', [AccountController::class, 'consent']);
    Route::post('me/delete-request', [AccountController::class, 'requestDeletion']);
    Route::post('me/delete-request/cancel', [AccountController::class, 'cancelDeletion']);
    Route::post('me/google/link', [AccountController::class, 'linkGoogle'])->middleware('throttle:google');
    Route::delete('me/google/link', [AccountController::class, 'unlinkGoogle']);
    Route::post('me/password', [AccountController::class, 'createPassword']);

    Route::get('me/reports', [ReportController::class, 'mine']);
    Route::post('me/reports/seen', [ReportController::class, 'seen']);
    Route::post('questions/{question}/reports', [ReportController::class, 'store']);

    Route::get('me/review-bank/summary', [ReviewBankController::class, 'summary']);
    Route::get('me/review-bank', [ReviewBankController::class, 'index']);
    Route::get('me/bookmarks', [ReviewBankController::class, 'bookmarks']);
    Route::put('me/bookmarks/{question}', [ReviewBankController::class, 'addBookmark']);
    Route::delete('me/bookmarks/{questionId}', [ReviewBankController::class, 'removeBookmark']);

    Route::get('dashboard/summary', DashboardController::class);

    Route::get('materials', [MaterialController::class, 'index']);
    Route::get('materials/{material:slug}', [MaterialController::class, 'show']);

    Route::get('packages', [PackageController::class, 'index']);
    Route::get('practice/subcategories', [PracticeController::class, 'subcategories']);
    Route::get('scoring-config/active', [ScoringConfigController::class, 'active']);

    Route::controller(AttemptController::class)->prefix('attempts')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store')->middleware('throttle:30,1');
        Route::get('{attempt}', 'show');
        Route::put('{attempt}/answers', 'saveAnswers')->middleware('throttle:autosave');
        Route::post('{attempt}/check', 'check');
        Route::post('{attempt}/pause', 'pause');
        Route::post('{attempt}/resume', 'resume');
        Route::post('{attempt}/submit', 'submit');
        Route::get('{attempt}/result', 'result');
        Route::get('{attempt}/review', 'review');
    });

    Route::controller(PaymentController::class)->prefix('payments')->group(function () {
        Route::get('/', 'index');
        Route::post('/', 'store')->middleware('throttle:10,1');
        Route::get('{payment}', 'show');
        Route::post('{payment}/proof', 'proof')->middleware('throttle:10,1');
        Route::post('{payment}/simulate-callback', 'simulateCallback');
    });

    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('stats', Admin\StatsController::class);
        Route::get('analytics', [Admin\SupportAdminController::class, 'analytics']);
        Route::get('question-subcategories', [Admin\QuestionSubcategoryController::class, 'index']);
        Route::post('question-subcategories', [Admin\QuestionSubcategoryController::class, 'store']);

        Route::controller(Admin\QuestionImportController::class)->prefix('questions')->group(function () {
            Route::get('import/template', 'template');
            Route::post('import/preview', 'preview');
            Route::post('import/{batch}/commit', 'commit');
            Route::get('import/{batch}/errors.csv', 'errors');
            Route::post('import/{batch}/rollback', 'rollback');
            Route::get('imports', 'index');
        });
        Route::post('questions/bulk-review', [Admin\QuestionController::class, 'bulkReview']);
        Route::post('questions/{question}/reports/close', [Admin\ReportController::class, 'closeForQuestion']);
        Route::apiResource('questions', Admin\QuestionController::class)->except('show');
        Route::apiResource('materials', Admin\MaterialController::class)->except('show');
        Route::apiResource('packages', Admin\PackageController::class)->except('show');
        Route::apiResource('announcements', Admin\AnnouncementController::class)->except('show');

        Route::get('reports', [Admin\ReportController::class, 'index']);
        Route::patch('reports/{report}', [Admin\ReportController::class, 'update']);

        Route::get('media', [Admin\MediaController::class, 'index']);
        Route::post('media', [Admin\MediaController::class, 'store']);
        Route::delete('media/{media}', [Admin\MediaController::class, 'destroy']);

        Route::get('faqs', [Admin\SupportAdminController::class, 'faqs']);
        Route::post('faqs', [Admin\SupportAdminController::class, 'storeFaq']);
        Route::put('faqs/{faq}', [Admin\SupportAdminController::class, 'updateFaq']);
        Route::delete('faqs/{faq}', [Admin\SupportAdminController::class, 'destroyFaq']);
        Route::get('settings/support', [Admin\SupportAdminController::class, 'supportSettings']);
        Route::put('settings/support', [Admin\SupportAdminController::class, 'updateSupportSettings']);
        Route::get('legal/{type}', [Admin\SupportAdminController::class, 'legalVersions']);
        Route::put('legal/{type}', [Admin\SupportAdminController::class, 'updateLegal']);

        Route::get('users', [Admin\UserController::class, 'index']);
        Route::patch('users/{user}', [Admin\UserController::class, 'update']);
        Route::post('users/{user}/reset-devices', [Admin\UserController::class, 'resetDevices']);
        Route::delete('users/{user}/devices/{deviceId}', [Admin\UserController::class, 'revokeDevice']);
        Route::post('users/{user}/purge', [Admin\SupportAdminController::class, 'purgeUser']);

        Route::get('plans', [Admin\PlanController::class, 'index']);
        Route::put('plans/{plan}', [Admin\PlanController::class, 'update']);

        Route::get('transactions', [Admin\TransactionController::class, 'index']);
        Route::post('transactions/{transaction}/verify', [Admin\TransactionController::class, 'verify']);
        Route::post('transactions/{transaction}/cancel', [Admin\TransactionController::class, 'cancel']);
        Route::post('transactions/{transaction}/note', [Admin\TransactionController::class, 'note']);

        Route::get('configs', [Admin\ScoringConfigController::class, 'index']);
        Route::post('configs', [Admin\ScoringConfigController::class, 'store']);
        Route::put('configs/{config}', [Admin\ScoringConfigController::class, 'update']);
        Route::post('configs/{config}/activate', [Admin\ScoringConfigController::class, 'activate']);
    });
});

if (app()->environment('local')) {
    Route::post('dev/reset', [DevController::class, 'reset']);
}
