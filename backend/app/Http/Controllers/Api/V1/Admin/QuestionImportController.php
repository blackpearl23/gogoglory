<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ImportBatch;
use App\Models\ImportRow;
use App\Services\Import\QuestionCsvImporter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

/**
 * Impor soal massal via CSV (PRD F3): template → pratinjau → commit → baris gagal → riwayat/rollback.
 */
class QuestionImportController extends Controller
{
    public function __construct(private readonly QuestionCsvImporter $importer) {}

    public function template(): Response
    {
        return $this->csv($this->importer->template(), 'template-impor-soal.csv');
    }

    public function preview(Request $request): JsonResponse
    {
        $file = $request->file('file');
        if ($file && $file->getSize() > config('gogoglory.import.max_kb') * 1024) {
            throw new ApiException(413, 'FILE_TOO_LARGE', 'Ukuran file maksimal 2 MB.');
        }
        $data = $request->validate([
            'file' => ['required', 'file', 'extensions:csv,txt'],
            'mode' => ['nullable', Rule::in(['add', 'upsert'])],
            'autoCreateSubcategory' => ['nullable', Rule::in(['true', 'false', '1', '0', true, false])],
        ], ['file.required' => 'Pilih file CSV.', 'file.extensions' => 'File harus berformat .csv.']);

        $text = (string) file_get_contents($file->getRealPath());
        if (! mb_check_encoding($text, 'UTF-8')) {
            throw ApiException::validation('File harus disimpan dengan encoding UTF-8 (Excel: "CSV UTF-8").');
        }
        $parsed = $this->importer->read($text);
        if ($parsed['missing'] !== []) {
            throw new ApiException(422, 'MISSING_COLUMNS', 'Kolom wajib tidak ada: '.implode(', ', $parsed['missing']).'.', ['missing' => $parsed['missing']]);
        }
        if ($parsed['rows'] === []) {
            throw ApiException::validation('File tidak berisi baris soal.');
        }
        $maxRows = (int) config('gogoglory.import.max_rows');
        if (count($parsed['rows']) > $maxRows) {
            throw ApiException::validation("Maksimal {$maxRows} baris soal per file.");
        }

        $rows = $this->importer->validate($parsed['rows'], $data['mode'] ?? 'add', filter_var($data['autoCreateSubcategory'] ?? false, FILTER_VALIDATE_BOOLEAN));
        $batch = $this->importer->storePreview($request->user(), $file->getClientOriginalName(), $rows);
        $counts = collect($rows)->countBy('status');

        return response()->json([
            'batchId' => $batch->id,
            'fileName' => $batch->file_name,
            'delimiter' => $parsed['delimiter'],
            'totalRows' => count($rows),
            'counts' => ['valid' => $counts['valid'] ?? 0, 'peringatan' => $counts['peringatan'] ?? 0, 'error' => $counts['error'] ?? 0],
            'unknownColumns' => $parsed['unknown'],
            'rows' => $rows,
        ]);
    }

    public function commit(Request $request, ImportBatch $batch): JsonResponse
    {
        $data = $request->validate([
            'mode' => ['required', Rule::in(['add', 'upsert'])],
            'autoCreateSubcategory' => ['required', 'boolean'],
        ]);
        if ($batch->status !== 'preview') {
            throw ApiException::conflict('ALREADY_COMMITTED', 'Batch ini sudah diimpor.');
        }

        return response()->json($this->importer->commit($batch, $data['mode'], $data['autoCreateSubcategory'])->toContract());
    }

    public function errors(ImportBatch $batch): Response
    {
        return $this->csv($this->importer->errorsCsv($batch), 'baris-gagal-'.preg_replace('/\.csv$/i', '', $batch->file_name).'.csv');
    }

    public function index(): JsonResponse
    {
        return response()->json(ImportBatch::query()->with('admin:id,name')->where('status', '!=', 'preview')->latest()->get()->map->toContract()->all());
    }

    public function rollback(ImportBatch $batch): JsonResponse
    {
        if ($batch->status !== 'done') {
            throw ApiException::notFound('Batch impor tidak ditemukan atau belum diimpor.');
        }

        return response()->json($this->importer->rollback($batch));
    }

    /**
     * Job harian: hasil pratinjau disimpan 24 jam.
     */
    public static function pruneOldRows(): int
    {
        $stale = ImportBatch::query()->where('status', 'preview')->where('created_at', '<', now()->subDay())->pluck('id');
        ImportBatch::query()->whereIn('id', $stale)->delete();

        return ImportRow::query()->where('created_at', '<', now()->subDay())->delete();
    }

    private function csv(string $content, string $name): Response
    {
        return response($content, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$name.'"',
        ]);
    }
}
