<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AttemptMode;
use App\Enums\QuestionCategory;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Services\Exam\AttemptService;
use App\Services\Exam\ExamPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AttemptController extends Controller
{
    public function __construct(
        private readonly AttemptService $attempts,
        private readonly ExamPresenter $presenter,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $attempts = $request->user()->attempts()
            ->orderByRaw('coalesce(finished_at, last_activity_at) desc')
            ->orderByDesc('id')
            ->get();

        return response()->json($attempts->map(fn (Attempt $attempt) => $this->presenter->historyItem($attempt))->all());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source' => ['required', Rule::in(['package', 'custom', 'cat', 'review-bank', 'bookmarks'])],
            'mode' => ['required', Rule::enum(AttemptMode::class)],
            'packageId' => ['required_if:source,package', 'nullable', 'string', 'max:40'],
            'category' => ['nullable', Rule::in([...QuestionCategory::values(), 'Campuran'])],
            'level' => ['nullable', Rule::in(['Mudah', 'Sedang', 'Sulit', 'Semua'])],
            'count' => ['nullable', 'integer', 'min:1', Rule::when(in_array($request->input('source'), ['review-bank', 'bookmarks'], true), 'max:50', 'max:200')],
            'durationMin' => ['nullable', 'integer', 'min:1', 'max:300'],
            'asTryout' => ['nullable', 'boolean'],
            'subcategoryId' => ['nullable', 'string', 'max:40'],
            'includeEmpty' => ['nullable', 'boolean'],
        ], ['count.max' => 'Jumlah soal melebihi batas.']);

        $attempt = $this->attempts->start($request->user(), $data);

        return response()->json(['attemptId' => $attempt->id]);
    }

    public function show(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->mutate($attempt, fn () => null); // terapkan aturan waktu terbaru

        return response()->json($this->presenter->session($attempt, $request->user()));
    }

    public function saveAnswers(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $data = $this->validateAnswers($request);
        $attempt = $this->attempts->saveAnswers($attempt, $data['answers'] ?? null, $data['flagged'] ?? null, $data['timings'] ?? null);
        $remaining = $attempt->remainingSeconds();

        return response()->json([
            'savedAt' => now()->toIso8601ZuluString(),
            'remainingSec' => $remaining === null ? null : (int) round($remaining),
        ]);
    }

    public function check(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $data = $request->validate([
            'questionId' => ['required', 'string', 'max:40'],
            'answer' => ['nullable', 'string', 'max:4'],
            ...$this->timingRules(),
        ]);

        $attempt = $this->attempts->check($attempt, $data['questionId'], $data['answer'] ?? null, $data['timings'] ?? null);
        $question = $this->attempts->questionsFor($attempt)->firstWhere('id', $data['questionId']) ?? throw ApiException::notFound('Soal tidak ditemukan.');

        return response()->json($this->presenter->reveal($attempt, $question, $request->user()));
    }

    public function pause(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $data = $this->validateAnswers($request);
        $attempt = $this->attempts->pause($attempt, $data['answers'] ?? null, $data['flagged'] ?? null, $data['timings'] ?? null);

        return response()->json($this->presenter->session($attempt, $request->user()));
    }

    public function resume(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $attempt = $this->attempts->resume($attempt);

        return response()->json($this->presenter->session($attempt, $request->user()));
    }

    public function submit(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $data = $this->validateAnswers($request);
        $attempt = $this->attempts->submit($attempt, $data['answers'] ?? null, $data['flagged'] ?? null, $data['timings'] ?? null);

        return response()->json(['attemptId' => $attempt->id]);
    }

    public function result(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->mutate($attempt, fn () => null);

        if (! $attempt->isSubmitted()) {
            throw ApiException::conflict('NOT_SUBMITTED', 'Hasil tersedia setelah attempt selesai.');
        }

        return response()->json($this->presenter->result($attempt->load('user')));
    }

    public function review(Request $request, Attempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->mutate($attempt, fn () => null);

        if (! $attempt->isSubmitted()) {
            throw new ApiException(403, 'NOT_SUBMITTED', 'Pembahasan muncul setelah paket selesai.');
        }

        return response()->json($this->presenter->review($attempt, $request->user()));
    }

    /**
     * Attempt orang lain diperlakukan sebagai tidak ada (tidak membocorkan keberadaannya).
     */
    private function authorizeOwner(Request $request, Attempt $attempt): void
    {
        if ($attempt->user_id !== $request->user()->id) {
            throw ApiException::notFound('Attempt tidak ditemukan.');
        }
    }

    /**
     * @return array{answers?: array<string, string|null>|null, flagged?: list<string>|null, timings?: array<string, array{sec: int, visits: int, changes: int}>|null}
     */
    private function validateAnswers(Request $request): array
    {
        return $request->validate([
            'answers' => ['nullable', 'array', 'max:300'],
            'answers.*' => ['nullable', 'string', 'max:4'],
            'flagged' => ['nullable', 'array', 'max:300'],
            'flagged.*' => ['string', 'max:40'],
            ...$this->timingRules(),
        ]);
    }

    /**
     * Waktu per soal (kumulatif): nilai negatif ditolak; batas atas ditegakkan TimingService.
     *
     * @return array<string, list<string>>
     */
    private function timingRules(): array
    {
        return [
            'timings' => ['nullable', 'array', 'max:300'],
            'timings.*.sec' => ['required', 'integer', 'min:0', 'max:86400'],
            'timings.*.visits' => ['required', 'integer', 'min:0', 'max:10000'],
            'timings.*.changes' => ['required', 'integer', 'min:0', 'max:10000'],
        ];
    }
}
