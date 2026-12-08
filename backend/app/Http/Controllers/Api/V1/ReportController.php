<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AnalyticsEvent;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Services\Exam\QuestionAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Laporan soal dari peserta (PRD F1).
 */
class ReportController extends Controller
{
    public function __construct(private readonly QuestionAccess $access) {}

    public function store(Request $request, Question $question): JsonResponse
    {
        $data = $request->validate([
            'category' => ['required', Rule::in(QuestionReport::CATEGORIES)],
            'message' => ['nullable', 'string', 'max:1000'],
            'attemptId' => ['nullable', 'string', 'max:26'],
        ], ['category.*' => 'Pilih jenis masalah.', 'message.max' => 'Keterangan maksimal 1.000 karakter.']);

        // Disimpan sebagai teks polos.
        $message = trim(strip_tags((string) ($data['message'] ?? '')));
        if ($data['category'] !== 'typo' && mb_strlen($message) < 10) {
            throw ApiException::validation('Jelaskan masalahnya minimal 10 karakter.');
        }

        $user = $request->user();
        if (! $this->access->hasSeen($user, $question->id)) {
            throw new ApiException(403, 'NOT_SEEN', 'Soal bisa dilaporkan setelah selesai dikerjakan atau dicek.');
        }
        $attemptId = isset($data['attemptId']) && $user->attempts()->whereKey($data['attemptId'])->exists() ? $data['attemptId'] : null;

        return DB::transaction(function () use ($user, $question, $data, $message, $attemptId) {
            // Satu laporan terbuka per soal per peserta: kirim ulang memperbarui laporan lama.
            $open = QuestionReport::query()->open()->where('user_id', $user->id)->where('question_id', $question->id)->lockForUpdate()->first();
            if ($open) {
                $open->update(['category' => $data['category'], 'message' => $message, 'attempt_id' => $attemptId ?? $open->attempt_id]);

                return response()->json(['id' => $open->id, 'updated' => true]);
            }

            $today = now(config('gogoglory.timezone'))->startOfDay()->utc();
            $limit = (int) config('gogoglory.reports_per_day');
            if (QuestionReport::query()->where('user_id', $user->id)->where('created_at', '>=', $today)->count() >= $limit) {
                throw new ApiException(429, 'TOO_MANY_REPORTS', "Batas {$limit} laporan per hari tercapai. Coba lagi besok, ya.");
            }

            $report = QuestionReport::query()->create([
                'question_id' => $question->id,
                'user_id' => $user->id,
                'attempt_id' => $attemptId,
                'category' => $data['category'],
                'message' => $message,
                'status' => 'baru',
            ]);
            AnalyticsEvent::record('question_reported', $user->id, ['category' => $data['category']]);

            return response()->json(['id' => $report->id, 'updated' => false]);
        });
    }

    public function mine(Request $request): JsonResponse
    {
        $reports = $request->user()->questionReports()->with('question:id,text')->latest('updated_at')->get();

        return response()->json($reports->map(fn (QuestionReport $r) => [
            'id' => $r->id,
            'questionId' => $r->question_id,
            'questionText' => Str::limit((string) $r->question?->text, 120),
            'category' => $r->category,
            'message' => $r->message,
            'status' => $r->status,
            'adminNote' => $r->admin_note,
            'createdAt' => $r->created_at->toIso8601ZuluString(),
            'closedAt' => $r->closed_at?->toIso8601ZuluString(),
            'unseen' => $r->isUnseen(),
        ])->all());
    }

    public function seen(Request $request): JsonResponse
    {
        $request->user()->questionReports()->update(['seen_by_user_at' => now()]);

        return response()->json(['ok' => true]);
    }
}
