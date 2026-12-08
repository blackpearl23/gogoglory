<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\QuestionResource;
use App\Models\Question;
use App\Models\QuestionReport;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/**
 * Antrean laporan soal (PRD F1), dikelompokkan per soal.
 */
class ReportController extends Controller
{
    public const URGENT_KEY_REPORTS = 3;

    public function index(Request $request): JsonResponse
    {
        $status = $request->query('status');
        $reports = QuestionReport::query()
            ->with(['user:id,name,email', 'handler:id,name'])
            ->when($status === 'terbuka', fn ($query) => $query->open())
            ->when($status && $status !== 'terbuka', fn ($query) => $query->where('status', $status))
            ->when($request->query('category'), fn ($query, $category) => $query->where('category', $category))
            ->when($request->query('questionId'), fn ($query, $id) => $query->where('question_id', $id))
            ->latest()
            ->get();

        $questions = Question::query()->whereIn('id', $reports->pluck('question_id')->unique())->get()->keyBy('id');

        $groups = $reports->groupBy('question_id')
            ->filter(fn (Collection $group, string $id) => $questions->has($id))
            ->map(function (Collection $group, string $id) use ($questions, $request) {
                $open = $group->whereIn('status', QuestionReport::OPEN);

                return [
                    'question' => (new QuestionResource($questions->get($id)))->toArray($request),
                    'count' => $group->count(),
                    'openCount' => $open->count(),
                    'topCategory' => $group->countBy('category')->sortDesc()->keys()->first(),
                    'lastAt' => $group->max('updated_at')->toIso8601ZuluString(),
                    'urgent' => $open->where('category', 'kunci_salah')->count() >= self::URGENT_KEY_REPORTS,
                    'reports' => $group->map(fn (QuestionReport $r) => $this->present($r))->values()->all(),
                ];
            })
            ->sort(fn (array $a, array $b) => [$b['openCount'], $b['count'], $b['lastAt']] <=> [$a['openCount'], $a['count'], $a['lastAt']])
            ->values();

        return response()->json($groups->all());
    }

    public function update(Request $request, QuestionReport $report): JsonResponse
    {
        $data = $this->validateClosing($request, [...QuestionReport::OPEN, ...QuestionReport::CLOSING]);
        $this->close($report, $data['status'], $data['adminNote'], $request->user()->id);

        return response()->json($this->present($report->fresh(['user', 'handler'])));
    }

    /**
     * Tutup semua laporan terbuka untuk satu soal sekaligus (mis. setelah soal diperbaiki).
     */
    public function closeForQuestion(Request $request, Question $question): JsonResponse
    {
        $data = $this->validateClosing($request, QuestionReport::CLOSING);
        $open = QuestionReport::query()->open()->where('question_id', $question->id)->get();
        $open->each(fn (QuestionReport $r) => $this->close($r, $data['status'], $data['adminNote'], $request->user()->id));

        return response()->json(['closed' => $open->count()]);
    }

    /**
     * @param  list<string>  $allowed
     * @return array{status: string, adminNote: string}
     */
    private function validateClosing(Request $request, array $allowed): array
    {
        $data = $request->validate([
            'status' => ['required', Rule::in($allowed)],
            'adminNote' => ['nullable', 'string', 'max:1000'],
        ], ['status.*' => 'Status tidak valid.']);
        $note = trim((string) ($data['adminNote'] ?? ''));

        if (in_array($data['status'], QuestionReport::NEEDS_NOTE, true) && $note === '') {
            throw ApiException::validation('Isi catatan untuk peserta saat menutup laporan.');
        }

        return ['status' => $data['status'], 'adminNote' => $note];
    }

    private function close(QuestionReport $report, string $status, string $note, int $adminId): void
    {
        $report->update([
            'status' => $status,
            'admin_note' => $note !== '' ? $note : $report->admin_note,
            'handled_by' => $adminId,
            'closed_at' => in_array($status, QuestionReport::CLOSING, true) ? now() : null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(QuestionReport $r): array
    {
        return [
            'id' => $r->id,
            'userName' => $r->user?->name ?? '-',
            'userEmail' => $r->user?->email ?? '-',
            'attemptId' => $r->attempt_id,
            'category' => $r->category,
            'message' => $r->message,
            'status' => $r->status,
            'adminNote' => $r->admin_note,
            'handledBy' => $r->handler?->name,
            'createdAt' => $r->created_at->toIso8601ZuluString(),
            'closedAt' => $r->closed_at?->toIso8601ZuluString(),
        ];
    }
}
