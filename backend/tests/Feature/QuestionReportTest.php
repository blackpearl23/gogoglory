<?php

namespace Tests\Feature;

use App\Models\Package;
use App\Models\QuestionReport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F1: laporan soal.
 */
class QuestionReportTest extends TestCase
{
    use RefreshDatabase;

    private function finishedAttemptWith(array $questionIds): string
    {
        Package::create([
            'id' => 'pk-rep', 'name' => 'Paket lapor', 'description' => '', 'kind' => 'latihan',
            'question_ids' => $questionIds, 'duration_min' => null, 'is_premium' => false, 'is_active' => true,
        ]);
        $id = $this->postJson('/api/v1/attempts', ['source' => 'package', 'packageId' => 'pk-rep', 'mode' => 'ujian'])->json('attemptId');
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        return $id;
    }

    public function test_question_not_yet_finished_cannot_be_reported(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());

        $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'kunci_salah', 'message' => 'Kuncinya kurang tepat menurut saya.'])
            ->assertForbidden()->assertJsonPath('code', 'NOT_SEEN');
    }

    public function test_second_report_updates_the_open_one_and_message_is_required_except_typo(): void
    {
        $this->seedContent();
        $this->actingFromDevice(User::factory()->create());
        $attemptId = $this->finishedAttemptWith(['twk-01']);

        $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'kunci_salah', 'message' => 'pendek'])->assertUnprocessable();
        $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'typo'])->assertOk()->assertJsonPath('updated', false);
        $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'kunci_salah', 'message' => '<b>Kunci</b> seharusnya C, bukan D.', 'attemptId' => $attemptId])
            ->assertOk()->assertJsonPath('updated', true);

        $this->assertSame(1, QuestionReport::query()->count());
        $this->assertSame('Kunci seharusnya C, bukan D.', QuestionReport::query()->value('message'));
    }

    public function test_twenty_first_report_of_the_day_is_rejected(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $this->finishedAttemptWith(['twk-01']);
        for ($i = 0; $i < 20; $i++) {
            QuestionReport::query()->create(['question_id' => "q-{$i}", 'user_id' => $user->id, 'category' => 'typo', 'message' => '', 'status' => 'ditolak']);
        }

        $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'typo'])->assertStatus(429)->assertJsonPath('code', 'TOO_MANY_REPORTS');
    }

    public function test_admin_must_add_a_note_when_closing_and_user_sees_it_with_badge(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $this->finishedAttemptWith(['twk-01']);
        $reportId = $this->postJson('/api/v1/questions/twk-01/reports', ['category' => 'kunci_salah', 'message' => 'Kunci seharusnya C, bukan D.'])->json('id');

        $this->actingFromDevice(User::factory()->admin()->create());
        $this->patchJson("/api/v1/admin/reports/{$reportId}", ['status' => 'diperbaiki'])->assertUnprocessable();
        $this->patchJson("/api/v1/admin/reports/{$reportId}", ['status' => 'diperbaiki', 'adminNote' => 'Kunci sudah dikoreksi.'])->assertOk();

        $this->actingFromDevice($user);
        $this->getJson('/api/v1/me')->assertJsonPath('unseenReports', 1);
        $this->getJson('/api/v1/me/reports')->assertJsonPath('0.adminNote', 'Kunci sudah dikoreksi.')->assertJsonPath('0.unseen', true);
        $this->postJson('/api/v1/me/reports/seen')->assertOk();
        $this->getJson('/api/v1/me')->assertJsonPath('unseenReports', 0);
    }

    public function test_three_open_wrong_key_reports_flag_the_question_as_urgent_and_can_be_closed_at_once(): void
    {
        $this->seedContent();
        foreach (range(1, 3) as $i) {
            QuestionReport::query()->create(['question_id' => 'twk-01', 'user_id' => User::factory()->create()->id, 'category' => 'kunci_salah', 'message' => 'Kunci salah, mohon cek.', 'status' => 'baru']);
        }
        $this->actingFromDevice(User::factory()->admin()->create());

        $question = collect($this->getJson('/api/v1/admin/questions')->json())->firstWhere('id', 'twk-01');
        $this->assertTrue($question['urgent']);
        $this->assertSame(3, $question['openReports']);
        $this->getJson('/api/v1/admin/reports?status=terbuka')->assertJsonPath('0.urgent', true)->assertJsonPath('0.openCount', 3);
        $this->getJson('/api/v1/admin/stats')->assertJsonPath('newReports', 3);

        $this->postJson('/api/v1/admin/questions/twk-01/reports/close', ['status' => 'diperbaiki', 'adminNote' => 'Sudah diperbaiki.'])->assertOk()->assertJsonPath('closed', 3);
        $this->assertSame(0, QuestionReport::query()->open()->count());
    }

    public function test_changing_the_key_labels_old_attempt_reviews_without_rescoring(): void
    {
        $this->seedContent();
        $user = User::factory()->create();
        $this->actingFromDevice($user);
        $attemptId = $this->finishedAttemptWith(['twk-01']);
        $this->travel(1)->minutes();

        $this->actingFromDevice(User::factory()->admin()->create());
        $question = collect($this->getJson('/api/v1/admin/questions')->json())->firstWhere('id', 'twk-01');
        $this->putJson('/api/v1/admin/questions/twk-01', [...$question, 'answer' => 'A'])->assertOk();

        $this->actingFromDevice($user);
        $this->assertNotNull($this->getJson("/api/v1/attempts/{$attemptId}/review")->json('0.keyUpdatedAt'));
    }
}
