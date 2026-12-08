<?php

namespace Tests\Feature;

use App\Models\Attempt;
use App\Models\Package;
use App\Models\User;
use App\Models\UserQuestionProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F2: Bank Kesalahan & bookmark.
 */
class ReviewBankTest extends TestCase
{
    use RefreshDatabase;

    private function package(array $questionIds): string
    {
        Package::create([
            'id' => 'pk-bank', 'name' => 'Paket uji bank', 'description' => '', 'kind' => 'latihan',
            'question_ids' => $questionIds, 'duration_min' => null, 'is_premium' => false, 'is_active' => true,
        ]);

        return 'pk-bank';
    }

    /**
     * @param  array<string, string>  $answers
     */
    private function submitPackage(string $packageId, array $answers): string
    {
        $id = $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => $packageId, 'mode' => 'ujian'])->assertOk()->json('attemptId');
        $this->postJson("/api/v1/attempts/{$id}/submit", ['answers' => $answers])->assertOk();

        return $id;
    }

    /**
     * @param  array<string, string>  $answers
     */
    private function submitReview(array $answers, string $category = 'Campuran'): string
    {
        $id = $this->postJson('/api/v1/attempts', ['source' => 'review-bank', 'category' => $category, 'count' => 10, 'mode' => 'ujian'])->assertOk()->json('attemptId');
        $this->postJson("/api/v1/attempts/{$id}/submit", ['answers' => $answers])->assertOk();

        return $id;
    }

    private function bankStatus(User $user, string $questionId): ?string
    {
        return UserQuestionProgress::query()->where('user_id', $user->id)->where('question_id', $questionId)->value('review_status');
    }

    public function test_wrong_and_empty_answers_enter_the_bank_and_tkp_below_four_counts_as_wrong(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);

        // twk-01 benar (D), twk-02 salah, tiu-01 kosong; tkp-01: C bernilai 2 (masuk), lalu E bernilai 4 (tidak).
        $attemptId = $this->submitPackage($this->package(['twk-01', 'twk-02', 'tiu-01', 'tkp-01']), ['twk-01' => 'D', 'twk-02' => 'A', 'tkp-01' => 'C']);

        $this->assertNull($this->bankStatus($user, 'twk-01'));
        $this->assertSame('aktif', $this->bankStatus($user, 'twk-02'));
        $this->assertSame('aktif', $this->bankStatus($user, 'tiu-01'));
        $this->assertSame('kosong', UserQuestionProgress::query()->where('user_id', $user->id)->where('question_id', 'tiu-01')->value('last_reason'));
        $this->assertSame('aktif', $this->bankStatus($user, 'tkp-01'));
        $this->getJson("/api/v1/attempts/{$attemptId}/result")->assertJsonPath('reviewBankAdded', 3);

        $summary = $this->getJson('/api/v1/me/review-bank/summary')->assertOk();
        $summary->assertJsonPath('perCat.TWK.active', 1)->assertJsonPath('perCat.TIU.active', 1)->assertJsonPath('perCat.TKP.active', 1);
    }

    public function test_tkp_answer_with_weight_four_does_not_enter_the_bank(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);

        $this->submitPackage($this->package(['tkp-01']), ['tkp-01' => 'E']);

        $this->assertNull($this->bankStatus($user, 'tkp-01'));
    }

    public function test_question_is_mastered_after_two_correct_in_a_row_and_returns_when_wrong_again(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $this->submitPackage($this->package(['twk-02']), ['twk-02' => 'A']);

        $first = $this->submitReview(['twk-02' => 'B']);
        $this->assertSame('aktif', $this->bankStatus($user, 'twk-02'));
        $this->assertSame('latihan-ulang', Attempt::query()->find($first)->kind->value);

        $this->submitReview(['twk-02' => 'B']);
        $this->assertSame('dikuasai', $this->bankStatus($user, 'twk-02'));

        // Dikuasai → tidak lagi diambil latihan ulang.
        $this->postJson('/api/v1/attempts', ['source' => 'review-bank', 'category' => 'TWK', 'mode' => 'ujian'])->assertUnprocessable()->assertJsonPath('code', 'EMPTY_POOL');

        // Salah lagi di latihan mana pun → aktif kembali, streak 0.
        $this->submitPackage('pk-bank', ['twk-02' => 'C']);
        $this->assertSame('aktif', $this->bankStatus($user, 'twk-02'));
        $this->assertSame(0, UserQuestionProgress::query()->where('user_id', $user->id)->where('question_id', 'twk-02')->value('correct_streak'));
    }

    public function test_review_practice_only_takes_active_questions_of_the_chosen_category(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $this->submitPackage($this->package(['twk-02', 'tiu-01']), ['twk-02' => 'A', 'tiu-01' => 'A']);

        $id = $this->postJson('/api/v1/attempts', ['source' => 'review-bank', 'category' => 'TIU', 'mode' => 'belajar'])->assertOk()->json('attemptId');

        $this->assertSame(['tiu-01'], Attempt::query()->find($id)->question_ids);
        $this->postJson('/api/v1/attempts', ['source' => 'review-bank', 'category' => 'TKP', 'mode' => 'ujian'])->assertUnprocessable();
    }

    public function test_premium_questions_are_locked_and_excluded_after_premium_expires(): void
    {
        $this->seedContent();
        $user = User::factory()->premium()->create();
        $this->actingFromDevice($user);
        Package::create([
            'id' => 'pk-prem', 'name' => 'Premium', 'description' => '', 'kind' => 'latihan',
            'question_ids' => ['twk-07', 'twk-02'], 'duration_min' => null, 'is_premium' => true, 'is_active' => true,
        ]);
        $this->submitPackage('pk-prem', ['twk-07' => 'Z', 'twk-02' => 'A']);

        $user->forceFill(['premium_until' => now()->subDay()])->save();
        $this->actingFromDevice($user->fresh());

        $this->getJson('/api/v1/me/review-bank/summary')->assertJsonPath('perCat.TWK.active', 1)->assertJsonPath('perCat.TWK.locked', 1);
        $id = $this->postJson('/api/v1/attempts', ['source' => 'review-bank', 'category' => 'TWK', 'mode' => 'ujian'])->assertOk()->json('attemptId');
        $this->assertSame(['twk-02'], Attempt::query()->find($id)->question_ids);
    }

    public function test_review_practice_is_not_ranking_eligible_but_appears_in_history(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $this->submitPackage($this->package(['twk-02']), ['twk-02' => 'A']);

        $id = $this->submitReview(['twk-02' => 'A']);

        $this->getJson("/api/v1/attempts/{$id}/result")->assertJsonPath('kind', 'latihan-ulang')->assertJsonPath('rankingEligible', false)->assertJsonPath('percentile', null);
        $this->assertContains('latihan-ulang', collect($this->getJson('/api/v1/attempts')->json())->pluck('kind')->all());
    }

    public function test_bookmarks_require_a_finished_question_and_can_be_removed(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $this->putJson('/api/v1/me/bookmarks/twk-01')->assertForbidden()->assertJsonPath('code', 'NOT_SEEN');

        // Mode ujian yang masih berjalan: belum boleh.
        $running = $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => $this->package(['twk-01']), 'mode' => 'ujian'])->json('attemptId');
        $this->putJson('/api/v1/me/bookmarks/twk-01')->assertForbidden();

        $this->postJson("/api/v1/attempts/{$running}/submit")->assertOk();
        $this->putJson('/api/v1/me/bookmarks/twk-01')->assertOk();
        $this->putJson('/api/v1/me/bookmarks/twk-01')->assertOk(); // idempoten
        $this->getJson('/api/v1/me/bookmarks')->assertJsonCount(1)->assertJsonPath('0.questionId', 'twk-01');
        $this->getJson("/api/v1/attempts/{$running}/review")->assertJsonPath('0.bookmarked', true);

        $this->deleteJson('/api/v1/me/bookmarks/twk-01')->assertOk();
        $this->getJson('/api/v1/me/bookmarks')->assertJsonCount(0);
    }
}
