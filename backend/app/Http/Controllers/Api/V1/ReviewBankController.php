<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\QuestionCategory;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Bookmark;
use App\Models\Question;
use App\Models\QuestionSubcategory;
use App\Models\User;
use App\Models\UserQuestionProgress;
use App\Services\Exam\QuestionAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Bank Kesalahan & bookmark (PRD F2). Soal nonaktif disembunyikan tanpa menghapus datanya;
 * soal premium untuk akun yang premiumnya habis tetap tercatat tetapi terkunci.
 */
class ReviewBankController extends Controller
{
    public function __construct(private readonly QuestionAccess $access) {}

    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $rows = $this->rows($user)->get();
        $locked = fn (UserQuestionProgress $row) => $row->question->is_premium && ! $user->isPremium();

        $perCat = collect(QuestionCategory::values())->mapWithKeys(function (string $category) use ($rows, $locked) {
            $inCat = $rows->filter(fn ($r) => $r->category === $category);

            return [$category => [
                'active' => $inCat->filter(fn ($r) => $r->review_status === 'aktif' && ! $locked($r))->count(),
                'mastered' => $inCat->where('review_status', 'dikuasai')->count(),
                'locked' => $inCat->filter(fn ($r) => $r->review_status === 'aktif' && $locked($r))->count(),
            ]];
        });

        $subcategories = QuestionSubcategory::query()->ordered()->get()->map(fn (QuestionSubcategory $s) => [
            'id' => $s->id,
            'category' => $s->category->value,
            'name' => $s->name,
            'active' => $rows->filter(fn ($r) => $r->subcategory_id === $s->id && $r->review_status === 'aktif' && ! $locked($r))->count(),
            'mastered' => $rows->filter(fn ($r) => $r->subcategory_id === $s->id && $r->review_status === 'dikuasai')->count(),
        ])->filter(fn (array $s) => $s['active'] + $s['mastered'] > 0)->values();

        return response()->json([
            'perCat' => $perCat,
            'subcategories' => $subcategories->all(),
            'bookmarks' => $user->bookmarks()->whereIn('question_id', Question::query()->live()->select('id'))->count(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['nullable', Rule::enum(QuestionCategory::class)],
            'subcategoryId' => ['nullable', 'string', 'max:40'],
            'status' => ['nullable', Rule::in(['aktif', 'dikuasai'])],
            'includeEmpty' => ['nullable', Rule::in(['true', 'false', '1', '0'])],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $user = $request->user();
        $page = $this->rows($user)
            ->where('review_status', $data['status'] ?? 'aktif')
            ->when($data['category'] ?? null, fn ($query, $c) => $query->where('category', $c))
            ->when($data['subcategoryId'] ?? null, fn ($query, $s) => $query->where('subcategory_id', $s))
            ->when(in_array($data['includeEmpty'] ?? 'true', ['false', '0'], true), fn ($query) => $query->where('last_reason', '!=', 'kosong'))
            ->orderByDesc('wrong_count')
            ->orderByDesc('last_answered_at')
            ->paginate(20);

        return response()->json([
            'page' => $page->currentPage(),
            'perPage' => $page->perPage(),
            'total' => $page->total(),
            'items' => collect($page->items())->map(fn (UserQuestionProgress $r) => [
                'questionId' => $r->question_id,
                'category' => $r->category,
                'subcategoryId' => $r->subcategory_id,
                'subcategory' => $r->question->subcategory,
                'text' => Str::limit($r->question->text, 140),
                'status' => $r->review_status,
                'lastReason' => $r->last_reason ?? 'salah',
                'wrongCount' => $r->wrong_count,
                'correctStreak' => $r->correct_streak,
                'lastAnsweredAt' => $r->last_answered_at->toIso8601ZuluString(),
                'locked' => $r->question->is_premium && ! $user->isPremium(),
            ])->all(),
        ]);
    }

    public function bookmarks(Request $request): JsonResponse
    {
        $user = $request->user();
        $marks = $user->bookmarks()
            ->with('question')
            ->whereIn('question_id', Question::query()->live()->when($request->query('category'), fn ($q, $c) => $q->where('category', $c))->select('id'))
            ->latest('created_at')
            ->get();

        return response()->json($marks->map(fn (Bookmark $b) => [
            'questionId' => $b->question_id,
            'category' => $b->question->category->value,
            'subcategory' => $b->question->subcategory,
            'text' => Str::limit($b->question->text, 140),
            'createdAt' => $b->created_at?->toIso8601ZuluString(),
            'locked' => $b->question->is_premium && ! $user->isPremium(),
        ])->all());
    }

    public function addBookmark(Request $request, Question $question): JsonResponse
    {
        $user = $request->user();
        if (! $this->access->hasSeen($user, $question->id)) {
            throw new ApiException(403, 'NOT_SEEN', 'Soal bisa disimpan setelah selesai dikerjakan atau dicek.');
        }
        if (! $user->bookmarks()->where('question_id', $question->id)->exists()) {
            $max = (int) config('gogoglory.max_bookmarks');
            if ($user->bookmarks()->count() >= $max) {
                throw ApiException::validation("Maksimal {$max} soal tersimpan. Hapus beberapa dulu.");
            }
            Bookmark::query()->insert(['user_id' => $user->id, 'question_id' => $question->id, 'created_at' => now()]);
        }

        return response()->json(['ok' => true]);
    }

    public function removeBookmark(Request $request, string $questionId): JsonResponse
    {
        $request->user()->bookmarks()->where('question_id', $questionId)->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * Baris progres milik user untuk soal yang masih tayang.
     *
     * @return Builder<UserQuestionProgress>
     */
    private function rows(User $user)
    {
        return UserQuestionProgress::query()
            ->with('question')
            ->where('user_id', $user->id)
            ->whereNotNull('review_status')
            ->whereIn('question_id', Question::query()->live()->select('id'));
    }
}
