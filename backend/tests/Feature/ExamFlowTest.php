<?php

namespace Tests\Feature;

use App\Enums\AttemptStatus;
use App\Models\Attempt;
use App\Models\Package;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExamFlowTest extends TestCase
{
    use RefreshDatabase;

    private function startPackage(string $packageId, string $mode = 'ujian'): string
    {
        return $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => $packageId, 'mode' => $mode])
            ->assertOk()
            ->json('attemptId');
    }

    /**
     * Paket kecil dengan kunci yang diketahui: twk-01 (kunci D) dan tkp-01 (B=5, A=1).
     */
    private function knownPackage(?int $durationMin = 10): Package
    {
        return Package::create([
            'id' => 'pk-test', 'name' => 'Paket Uji', 'description' => '', 'kind' => 'latihan',
            'question_ids' => ['twk-01', 'tkp-01'], 'duration_min' => $durationMin, 'is_premium' => false, 'is_active' => true,
        ]);
    }

    public function test_exam_session_never_exposes_answer_keys_or_tkp_weights(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-to-mini-1');

        $response = $this->getJson("/api/v1/attempts/{$attemptId}");

        $response->assertOk()->assertJsonCount(7, 'questions');
        $questions = json_encode($response->json('questions'));
        $this->assertStringNotContainsString('"answer"', $questions);
        $this->assertStringNotContainsString('"score"', $questions);
        $this->assertStringNotContainsString('"explanation"', $questions);
    }

    public function test_free_user_cannot_start_premium_package_and_gets_402(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $response = $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => 'pk-tiu-numerik', 'mode' => 'ujian']);

        $response->assertPaymentRequired()->assertJsonPath('code', 'PREMIUM_REQUIRED');
    }

    public function test_restarting_unfinished_package_returns_409_with_running_attempt(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-twk-dasar');

        $response = $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => 'pk-twk-dasar', 'mode' => 'ujian']);

        $response->assertConflict()
            ->assertJsonPath('code', 'ATTEMPT_IN_PROGRESS')
            ->assertJsonPath('data.attemptId', $attemptId);
    }

    public function test_submit_scores_with_active_config_including_tkp_weights(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');

        $this->postJson("/api/v1/attempts/{$attemptId}/submit", ['answers' => ['twk-01' => 'D', 'tkp-01' => 'A']])->assertOk();

        $result = $this->getJson("/api/v1/attempts/{$attemptId}/result")->assertOk();
        $result->assertJsonPath('result.total', 6)
            ->assertJsonPath('result.maxTotal', 10)
            ->assertJsonPath('result.perCat.TWK.correct', 1)
            ->assertJsonPath('result.perCat.TKP.score', 1)
            ->assertJsonPath('result.perCat.TKP.wrong', 1)
            ->assertJsonPath('endReason', 'submit');
    }

    public function test_belajar_check_reveals_explanation_and_locks_the_answer(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test', 'belajar');

        $reveal = $this->postJson("/api/v1/attempts/{$attemptId}/check", ['questionId' => 'twk-01', 'answer' => 'A']);
        $this->putJson("/api/v1/attempts/{$attemptId}/answers", ['answers' => ['twk-01' => 'D']])->assertOk();

        $reveal->assertOk()
            ->assertJsonPath('isCorrect', false)
            ->assertJsonPath('correctKey', 'D');
        $this->assertNotSame('', $reveal->json('explanation'));
        $this->assertSame(['twk-01' => 'A'], Attempt::find($attemptId)->answers);
    }

    public function test_check_is_forbidden_in_ujian_mode(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');

        $response = $this->postJson("/api/v1/attempts/{$attemptId}/check", ['questionId' => 'twk-01', 'answer' => 'D']);

        $response->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
    }

    public function test_pause_freezes_the_timer_and_rejects_answers_with_409(): void
    {
        $this->seedContent();
        $this->knownPackage(10);
        $this->actingFromDevice(User::factory()->create());
        $this->freezeSecond();
        $attemptId = $this->startPackage('pk-test');
        $this->travel(2)->minutes();
        $this->postJson("/api/v1/attempts/{$attemptId}/pause")->assertOk()->assertJsonPath('remainingSec', 480);
        $this->travel(30)->minutes();

        $answer = $this->putJson("/api/v1/attempts/{$attemptId}/answers", ['answers' => ['twk-01' => 'D']]);
        $resumed = $this->postJson("/api/v1/attempts/{$attemptId}/resume");

        $answer->assertConflict()->assertJsonPath('code', 'ATTEMPT_PAUSED');
        $resumed->assertOk()->assertJsonPath('remainingSec', 480)->assertJsonPath('status', 'in_progress');
    }

    public function test_attempt_paused_longer_than_24_hours_ends_and_is_scored_as_is(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');
        $this->postJson("/api/v1/attempts/{$attemptId}/pause", ['answers' => ['twk-01' => 'D']])->assertOk();
        $this->travel(25)->hours();

        $response = $this->postJson("/api/v1/attempts/{$attemptId}/resume");

        $response->assertConflict()->assertJsonPath('code', 'ATTEMPT_ENDED');
        $this->getJson("/api/v1/attempts/{$attemptId}/result")
            ->assertOk()
            ->assertJsonPath('endReason', 'pause-expired')
            ->assertJsonPath('result.total', 5);
    }

    public function test_time_limit_ends_attempt_and_rejects_later_answers(): void
    {
        $this->seedContent();
        $this->knownPackage(1);
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');
        $this->travel(61)->seconds();

        $response = $this->putJson("/api/v1/attempts/{$attemptId}/answers", ['answers' => ['twk-01' => 'D']]);

        $response->assertConflict()->assertJsonPath('code', 'ATTEMPT_ENDED');
        $this->assertSame('timeout', Attempt::find($attemptId)->end_reason->value);
    }

    public function test_sweep_command_ends_abandoned_timed_out_attempts(): void
    {
        $this->seedContent();
        $this->knownPackage(1);
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');
        $this->travel(2)->minutes();

        $this->artisan('gogoglory:sweep')->assertSuccessful();

        $this->assertSame(AttemptStatus::Submitted, Attempt::find($attemptId)->status);
    }

    public function test_only_unpaused_cat_simulation_in_ujian_mode_is_ranking_eligible(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $clean = $this->postJson('/api/v1/attempts', ['source' => 'cat', 'mode' => 'ujian'])->json('attemptId');
        $paused = $this->postJson('/api/v1/attempts', ['source' => 'cat', 'mode' => 'ujian'])->json('attemptId');
        $this->postJson("/api/v1/attempts/{$paused}/pause")->assertOk();
        $this->postJson("/api/v1/attempts/{$paused}/resume")->assertOk();

        $this->postJson("/api/v1/attempts/{$clean}/submit")->assertOk();
        $this->postJson("/api/v1/attempts/{$paused}/submit")->assertOk();

        $this->getJson("/api/v1/attempts/{$clean}/result")->assertJsonPath('rankingEligible', true);
        $this->getJson("/api/v1/attempts/{$paused}/result")->assertJsonPath('rankingEligible', false)->assertJsonPath('wasPaused', true);
    }

    public function test_free_user_review_unlocks_explanations_for_first_five_questions_only(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-twk-dasar');
        $this->postJson("/api/v1/attempts/{$attemptId}/submit")->assertOk();

        $review = $this->getJson("/api/v1/attempts/{$attemptId}/review");

        $review->assertOk()->assertJsonCount(6);
        $this->assertSame(5, collect($review->json())->whereNotNull('explanation')->count());
    }

    public function test_review_before_submit_returns_403(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->startPackage('pk-test');

        $response = $this->getJson("/api/v1/attempts/{$attemptId}/review");

        $response->assertForbidden()->assertJsonPath('code', 'NOT_SUBMITTED');
    }

    public function test_another_users_attempt_returns_404(): void
    {
        $this->seedContent();
        $this->knownPackage();
        $this->actingFromDevice(User::factory()->create(), 'device-owner-01');
        $attemptId = $this->startPackage('pk-test');
        $this->app['auth']->forgetGuards();
        $this->actingFromDevice(User::factory()->create(), 'device-intruder');

        $response = $this->getJson("/api/v1/attempts/{$attemptId}");

        $response->assertNotFound();
    }
}
