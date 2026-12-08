<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\TransactionStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\PaymentTransaction;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class StatsController extends Controller
{
    private const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    public function __invoke(): JsonResponse
    {
        $now = now(config('gogoglory.timezone'));
        $paidStatuses = [TransactionStatus::Paid, TransactionStatus::VerifiedByAdmin];
        $users = User::query()->where('role', UserRole::User);

        $paidLastWeek = PaymentTransaction::query()
            ->whereIn('status', $paidStatuses)
            ->where('paid_at', '>=', $now->copy()->subDays(6)->startOfDay())
            ->get(['amount', 'paid_at']);

        $tryouts = Attempt::query()->whereNotIn('kind', ['latihan', 'latihan-ulang'])->whereNotNull('max_total')->where('max_total', '>', 0)->get(['total', 'max_total']);

        return response()->json([
            'users' => (clone $users)->count(),
            'newUsers7d' => (clone $users)->where('created_at', '>=', $now->copy()->subDays(7))->count(),
            'premiumUsers' => (clone $users)->where('premium_until', '>', $now)->count(),
            'revenue' => (int) PaymentTransaction::query()->whereIn('status', $paidStatuses)->sum('amount'),
            'revenue7d' => collect(range(6, 0))->map(function (int $daysAgo) use ($now, $paidLastWeek) {
                $day = $now->copy()->subDays($daysAgo);

                return [
                    'day' => self::DAY_LABELS[$day->dayOfWeek],
                    'amount' => (int) $paidLastWeek->filter(fn (PaymentTransaction $t) => $t->paid_at->copy()->tz($day->tz)->isSameDay($day))->sum('amount'),
                ];
            })->values()->all(),
            'pendingManual' => PaymentTransaction::query()->where('status', TransactionStatus::AwaitingManualVerification)->count(),
            'avgTryoutScore' => $tryouts->isEmpty() ? 0 : (int) round($tryouts->avg(fn (Attempt $a) => $a->total / $a->max_total) * 550),
            'attempts' => Attempt::query()->count(),
            'questions' => [
                'total' => Question::query()->count(),
                'active' => Question::query()->live()->count(),
                'needReview' => Question::query()->where('is_reviewed', false)->count(),
            ],
            'revenueByPlan' => PaymentTransaction::query()->whereIn('status', $paidStatuses)
                ->selectRaw("coalesce(plan_name, 'Premium') as plan, count(*) as total, sum(amount) as revenue")
                ->groupBy('plan')->orderByDesc('revenue')->get()
                ->map(fn ($row) => ['planName' => $row->plan, 'count' => (int) $row->total, 'amount' => (int) $row->revenue])->all(),
            'newReports' => QuestionReport::query()->where('status', 'baru')->count(),
            'pendingDeletion' => User::query()->whereNotNull('deletion_requested_at')->whereNull('anonymized_at')->count(),
        ]);
    }
}
