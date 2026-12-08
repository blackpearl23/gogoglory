<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\QuestionRequest;
use App\Http\Resources\Admin\QuestionResource;
use App\Models\Attempt;
use App\Models\Package;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\QuestionStat;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class QuestionController extends Controller
{
    /**
     * Bank soal + sinyal laporan ("Perlu cek segera") dan statistik jawaban peserta.
     */
    public function index(Request $request): JsonResponse
    {
        $open = QuestionReport::query()->open()
            ->selectRaw('question_id, count(*) as total, sum(case when category = ? then 1 else 0 end) as key_reports', ['kunci_salah'])
            ->groupBy('question_id')->get()->keyBy('question_id');
        $stats = QuestionStat::query()->get()->keyBy('question_id');

        return response()->json(Question::query()->orderBy('category')->orderBy('id')->get()->map(fn (Question $question) => [
            ...(new QuestionResource($question))->toArray($request),
            'openReports' => (int) ($open[$question->id]->total ?? 0),
            'urgent' => (int) ($open[$question->id]->key_reports ?? 0) >= ReportController::URGENT_KEY_REPORTS,
            'stats' => $stats->get($question->id)?->toContract(),
        ])->all());
    }

    /**
     * Aksi massal "Tandai direview" (mis. setelah impor CSV).
     */
    public function bulkReview(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'min:1', 'max:1000'], 'ids.*' => ['string', 'max:40']], ['ids.required' => 'Pilih minimal satu soal.']);

        return response()->json(['updated' => Question::query()->whereIn('id', $data['ids'])->where('is_reviewed', false)->update(['is_reviewed' => true])]);
    }

    public function store(QuestionRequest $request): QuestionResource
    {
        $attributes = $request->toModelAttributes();
        $question = Question::create([
            ...$attributes,
            'id' => Str::lower($attributes['category']).'-'.Str::lower(Str::random(8)),
        ]);

        return new QuestionResource($question);
    }

    public function update(QuestionRequest $request, Question $question): QuestionResource
    {
        $attributes = $request->toModelAttributes();

        // Jenis soal tidak boleh diubah bila soal masih dipakai paket berjenis lain (pemisahan bank Latihan/Tryout).
        if ($attributes['type'] !== $question->type->value) {
            $packages = Package::query()
                ->where('kind', '!=', $attributes['type'])
                ->whereRaw('CAST(question_ids AS TEXT) LIKE ?', ['%"'.$question->id.'"%'])
                ->pluck('name');
            if ($packages->isNotEmpty()) {
                throw ApiException::validation('Soal ini masih dipakai paket '.$packages->implode(', ').'. Keluarkan dari paket tersebut sebelum mengubah jenisnya.');
            }
        }

        $question->update([...$attributes, 'key_updated_at' => $question->keyChangedBy($attributes) ? now() : $question->key_updated_at]);

        return new QuestionResource($question);
    }

    public function destroy(Question $question): JsonResponse
    {
        // CAST ke TEXT agar pencarian di kolom JSON portabel (PostgreSQL & SQLite). ID soal tervalidasi.
        $needle = '%"'.$question->id.'"%';
        $inUse = Attempt::query()->whereRaw('CAST(question_ids AS TEXT) LIKE ?', [$needle])->exists();
        if ($inUse) {
            throw ApiException::conflict('IN_USE', 'Soal sudah dipakai di riwayat peserta. Nonaktifkan saja agar riwayat tetap utuh.');
        }

        DB::transaction(function () use ($question, $needle) {
            Package::query()->whereRaw('CAST(question_ids AS TEXT) LIKE ?', [$needle])->get()
                ->each(fn (Package $package) => $package->update([
                    'question_ids' => array_values(array_diff($package->question_ids, [$question->id])),
                ]));
            $question->delete();
        });

        return response()->json(['ok' => true]);
    }
}
