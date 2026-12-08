<?php

namespace Tests\Feature;

use App\Models\AnalyticsEvent;
use App\Models\Attempt;
use App\Models\Package;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F8 (analisis waktu per soal) & F6 (kesehatan, analitik).
 */
class TimingMonitoringTest extends TestCase
{
    use RefreshDatabase;

    private function startTimed(int $durationMin = 10): string
    {
        Package::create([
            'id' => 'pk-time', 'name' => 'Paket waktu', 'description' => '', 'kind' => 'latihan',
            'question_ids' => ['twk-01', 'twk-02'], 'duration_min' => $durationMin, 'is_premium' => false, 'is_active' => true,
        ]);

        return $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => 'pk-time', 'mode' => 'ujian'])->assertOk()->json('attemptId');
    }

    public function test_cumulative_timings_are_idempotent_and_negative_values_rejected(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $id = $this->startTimed();
        $this->travel(2)->minutes();
        $timings = ['twk-01' => ['sec' => 40, 'visits' => 2, 'changes' => 1]];

        $this->putJson("/api/v1/attempts/{$id}/answers", ['timings' => $timings])->assertOk();
        $this->putJson("/api/v1/attempts/{$id}/answers", ['timings' => $timings])->assertOk();
        // Nilai lebih kecil (mis. kiriman lama yang terlambat) diabaikan.
        $this->putJson("/api/v1/attempts/{$id}/answers", ['timings' => ['twk-01' => ['sec' => 10, 'visits' => 1, 'changes' => 0]]])->assertOk();
        $this->putJson("/api/v1/attempts/{$id}/answers", ['timings' => ['twk-01' => ['sec' => -5, 'visits' => 1, 'changes' => 0]]])->assertUnprocessable();

        $this->assertSame(['sec' => 40, 'visits' => 2, 'changes' => 1], Attempt::query()->find($id)->timings['twk-01']);
        $this->getJson("/api/v1/attempts/{$id}")->assertJsonPath('timings.twk-01.sec', 40);
    }

    public function test_total_time_never_exceeds_the_time_spent(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $id = $this->startTimed();
        $this->travel(60)->seconds();

        $this->putJson("/api/v1/attempts/{$id}/answers", ['timings' => [
            'twk-01' => ['sec' => 300, 'visits' => 1, 'changes' => 0],
            'twk-02' => ['sec' => 300, 'visits' => 1, 'changes' => 0],
        ]])->assertOk();

        $total = array_sum(array_column(Attempt::query()->find($id)->timings, 'sec'));
        $this->assertLessThanOrEqual(65, $total);
    }

    public function test_result_shows_timing_per_component_and_old_attempts_hide_it(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $id = $this->startTimed();
        $this->travel(3)->minutes();
        $this->postJson("/api/v1/attempts/{$id}/submit", ['answers' => ['twk-01' => 'D'], 'timings' => [
            'twk-01' => ['sec' => 30, 'visits' => 1, 'changes' => 0],
            'twk-02' => ['sec' => 120, 'visits' => 2, 'changes' => 3],
        ]])->assertOk();

        $result = $this->getJson("/api/v1/attempts/{$id}/result")->assertOk();
        $result->assertJsonPath('timing.idealSec', 55)->assertJsonPath('timing.perCat.TWK.avgSec', 75)->assertJsonPath('timing.slowest.0.questionId', 'twk-02');
        $result->assertJsonPath('timing.changedOften.0.questionId', 'twk-02');
        $this->getJson("/api/v1/attempts/{$id}/review")->assertJsonPath('1.timeSpentSec', 120)->assertJsonPath('1.answerChanges', 3)->assertJsonPath('1.peerMedianSec', null);

        Attempt::query()->whereKey($id)->update(['timings' => null]);
        $this->getJson("/api/v1/attempts/{$id}/result")->assertOk()->assertJsonPath('timing', null);
    }

    public function test_daily_job_computes_question_statistics(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $id = $this->startTimed();
        $this->travel(1)->minutes();
        $this->postJson("/api/v1/attempts/{$id}/submit", ['answers' => ['twk-01' => 'D'], 'timings' => ['twk-01' => ['sec' => 30, 'visits' => 1, 'changes' => 0]]])->assertOk();

        $this->artisan('gogoglory:daily')->assertSuccessful();

        $this->assertDatabaseHas('question_stats', ['question_id' => 'twk-01', 'answered' => 1, 'pct_correct' => 100, 'median_sec' => 30]);
    }

    public function test_health_endpoint_reports_ok(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertExactJson(['status' => 'ok', 'database' => 'ok']);
    }

    public function test_analytics_accepts_only_client_events_without_personal_data_and_feeds_the_funnel(): void
    {
        $user = User::factory()->create();
        $headers = $this->deviceHeaders($user, 'device-an-0001');

        $this->withHeaders($headers)->postJson('/api/v1/analytics/events', ['events' => [
            ['name' => 'landing_view', 'path' => '/', 'anonId' => 'anon-1', 'props' => ['email' => 'x@y.z', 'ref' => 'ig']],
            ['name' => 'payment_paid', 'path' => '/', 'anonId' => 'anon-1'],
            ['name' => 'web_vital', 'path' => '/', 'anonId' => 'anon-1', 'props' => ['metric' => 'LCP', 'value' => 1800, 'page' => '/']],
        ]])->assertOk();
        $this->postJson('/api/v1/analytics/events', ['events' => array_fill(0, 21, ['name' => 'landing_view'])])->assertUnprocessable();

        $landing = AnalyticsEvent::query()->where('name', 'landing_view')->first();
        $this->assertSame(['ref' => 'ig'], $landing->props);
        $this->assertSame($user->id, $landing->user_id);
        $this->assertSame(0, AnalyticsEvent::query()->where('name', 'payment_paid')->count());

        $this->actingFromDevice(User::factory()->admin()->create());
        $funnel = $this->getJson('/api/v1/admin/analytics?days=7')->assertOk();
        $funnel->assertJsonPath('steps.0.count', 1)->assertJsonPath('vitals.0.metric', 'LCP')->assertJsonPath('vitals.0.good', true);
    }
}
