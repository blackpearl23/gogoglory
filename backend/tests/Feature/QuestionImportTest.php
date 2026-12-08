<?php

namespace Tests\Feature;

use App\Models\Attempt;
use App\Models\Question;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * PRD Tahap 2 · F3: impor soal massal via CSV.
 */
class QuestionImportTest extends TestCase
{
    use RefreshDatabase;

    private const HEADER = 'kode_soal,kategori,subkategori,jenis,level,akses,teks_soal,opsi_a,opsi_b,opsi_c,opsi_d,opsi_e,kunci,bobot_a,bobot_b,bobot_c,bobot_d,bobot_e,pembahasan';

    private const EXPLANATION = 'Pembahasan yang cukup panjang untuk lolos aturan minimal tiga puluh karakter.';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedContent();
        $this->actingFromDevice(User::factory()->admin()->create());
    }

    private function preview(string $csv, array $options = []): TestResponse
    {
        return $this->post('/api/v1/admin/questions/import/preview', [
            'file' => UploadedFile::fake()->createWithContent('soal.csv', $csv),
            ...$options,
        ], ['Accept' => 'application/json']);
    }

    private function row(string $code, string $category = 'TWK', string $sub = 'Sejarah', string $answer = 'B', string $scores = ',,,,'): string
    {
        return "{$code},{$category},{$sub},latihan,Mudah,free,Teks soal {$code} yang unik?,A1,B1,C1,D1,E1,{$answer},{$scores},".self::EXPLANATION;
    }

    private function commit(string $batchId, string $mode = 'add', bool $auto = false): TestResponse
    {
        return $this->postJson("/api/v1/admin/questions/import/{$batchId}/commit", ['mode' => $mode, 'autoCreateSubcategory' => $auto]);
    }

    public function test_downloaded_template_imports_back_without_errors(): void
    {
        $template = $this->get('/api/v1/admin/questions/import/template')->assertOk()->getContent();

        $response = $this->preview($template)->assertOk();

        $this->assertSame(0, $response->json('counts.error'));
        $this->assertSame(2, $response->json('totalRows'));
    }

    public function test_semicolon_files_quotes_commas_and_newlines_are_read_intact(): void
    {
        $csv = str_replace(',', ';', self::HEADER)."\r\n"
            .'K-1;TWK;Sejarah;latihan;Mudah;free;"Baris satu, dengan koma'."\n".'baris dua ""dikutip""";A;B;C;D;E;A;;;;;;'.self::EXPLANATION."\r\n";

        $response = $this->preview($csv)->assertOk()->assertJsonPath('delimiter', ';');

        $this->assertSame("Baris satu, dengan koma\nbaris dua \"dikutip\"", $response->json('rows.0.data.text'));
        $this->assertSame('valid', $response->json('rows.0.status'));
    }

    public function test_file_missing_required_columns_is_rejected_with_their_names(): void
    {
        $this->preview("kategori,teks_soal\r\nTWK,Soal?\r\n")
            ->assertUnprocessable()
            ->assertJsonPath('code', 'MISSING_COLUMNS')
            ->assertJsonPath('message', 'Kolom wajib tidak ada: subkategori, jenis, level, akses, opsi_a, opsi_b, opsi_c, opsi_d, opsi_e, pembahasan.');
    }

    public function test_tkp_weights_must_be_unique_and_between_one_and_five(): void
    {
        $csv = self::HEADER."\r\n"
            .$this->row('T-1', 'TKP', 'Pelayanan Publik', '', '1,2,3,4,4')."\r\n"
            .$this->row('T-2', 'TKP', 'Pelayanan Publik', '', '1,2,3,4,9')."\r\n"
            .$this->row('T-3', 'TKP', 'Pelayanan Publik', '', '2,5,3,1,4')."\r\n";

        $rows = $this->preview($csv)->assertOk()->json('rows');

        $this->assertSame(['error', 'error', 'valid'], array_column($rows, 'status'));
        $this->assertStringContainsString('harus berbeda', $rows[0]['messages'][0]);
    }

    public function test_commit_saves_only_valid_rows_as_needing_review_and_failed_rows_can_be_downloaded(): void
    {
        $csv = self::HEADER."\r\n".$this->row('OK-1')."\r\n".$this->row('BAD-1', 'TWK', 'Sejarah', 'Z')."\r\n".$this->row('NEW-1', 'TWK', 'Subkategori Baru')."\r\n";
        $batchId = $this->preview($csv, ['autoCreateSubcategory' => 'true'])->assertOk()->json('batchId');

        $this->commit($batchId, 'add', true)->assertOk()->assertJsonPath('added', 2)->assertJsonPath('skipped', 1);

        $imported = Question::query()->where('import_batch_id', $batchId)->get();
        $this->assertSame(['NEW-1', 'OK-1'], $imported->pluck('external_code')->sort()->values()->all());
        $this->assertFalse($imported->contains('is_reviewed', true));
        $this->assertSame(0, Question::query()->live()->where('import_batch_id', $batchId)->count());

        $errors = $this->get("/api/v1/admin/questions/import/{$batchId}/errors.csv")->assertOk()->getContent();
        $this->assertStringContainsString('BAD-1', $errors);
        $this->assertStringContainsString('Kunci harus A–E', $errors);
        $this->assertStringNotContainsString('OK-1', $errors);
    }

    public function test_upsert_mode_updates_by_code_without_changing_the_internal_id(): void
    {
        $this->commit($this->preview(self::HEADER."\r\n".$this->row('UP-1')."\r\n")->json('batchId'))->assertOk();
        $id = Question::query()->where('external_code', 'UP-1')->value('id');

        $this->preview(self::HEADER."\r\n".$this->row('UP-1')."\r\n")->assertOk()->assertJsonPath('rows.0.status', 'error');
        $second = $this->preview(self::HEADER."\r\n".$this->row('UP-1', 'TWK', 'Sejarah', 'C')."\r\n", ['mode' => 'upsert'])->json('batchId');
        $this->commit($second, 'upsert')->assertOk()->assertJsonPath('updated', 1);

        $question = Question::query()->where('external_code', 'UP-1')->first();
        $this->assertSame($id, $question->id);
        $this->assertSame('C', $question->answer);
    }

    public function test_rollback_deletes_unused_questions_and_deactivates_used_ones(): void
    {
        $batchId = $this->preview(self::HEADER."\r\n".$this->row('RB-1')."\r\n".$this->row('RB-2')."\r\n")->json('batchId');
        $this->commit($batchId)->assertOk();
        $used = Question::query()->where('external_code', 'RB-2')->first();
        Attempt::query()->forceCreate([
            'user_id' => User::factory()->create()->id, 'kind' => 'latihan', 'mode' => 'ujian', 'title' => 'x', 'scoring_config_id' => 'cfg-2024-umum',
            'question_ids' => [$used->id], 'answers' => [], 'flagged' => [], 'revealed' => [], 'status' => 'submitted', 'active_sec' => 0, 'was_paused' => false, 'last_activity_at' => now(),
        ]);

        $this->postJson("/api/v1/admin/questions/import/{$batchId}/rollback")->assertOk()->assertJsonPath('deleted', 1)->assertJsonPath('deactivated', 1);

        $this->assertNull(Question::query()->where('external_code', 'RB-1')->first());
        $this->assertFalse($used->fresh()->is_active);
        $this->getJson('/api/v1/admin/questions/imports')->assertJsonPath('0.status', 'rolled_back');
    }

    public function test_bulk_review_marks_selected_questions_as_reviewed(): void
    {
        $this->commit($this->preview(self::HEADER."\r\n".$this->row('BR-1')."\r\n")->json('batchId'))->assertOk();
        $id = Question::query()->where('external_code', 'BR-1')->value('id');

        $this->postJson('/api/v1/admin/questions/bulk-review', ['ids' => [$id]])->assertOk()->assertJsonPath('updated', 1);

        $this->assertTrue(Question::query()->find($id)->isLive());
    }
}
