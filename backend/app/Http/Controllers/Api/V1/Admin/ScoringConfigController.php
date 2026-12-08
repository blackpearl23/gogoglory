<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\QuestionCategory;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\ScoringConfig;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ScoringConfigController extends Controller
{
    public function index(): JsonResponse
    {
        $configs = ScoringConfig::query()->orderByDesc('year')->orderBy('created_at')->orderBy('id')->get();

        $used = Attempt::query()->whereIn('scoring_config_id', $configs->pluck('id'))->distinct()->pluck('scoring_config_id')->flip();

        return response()->json([
            'configs' => $configs->map(fn (ScoringConfig $config) => [...$config->toContract(), 'inUse' => $used->has($config->id)])->all(),
            'activeId' => $configs->firstWhere('is_active', true)?->id,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(ScoringConfig::create($this->validated($request))->toContract());
    }

    public function update(Request $request, ScoringConfig $config): JsonResponse
    {
        // Attempt lama menunjuk config ini (hasil & pembahasan dihitung darinya), jadi config yang sudah dipakai tidak diubah.
        if (Attempt::query()->where('scoring_config_id', $config->id)->exists()) {
            throw ApiException::conflict('CONFIG_IN_USE', 'Konfigurasi ini sudah dipakai attempt peserta. Duplikat, ubah salinannya, lalu aktifkan.');
        }

        $config->update($this->validated($request));

        return response()->json($config->toContract());
    }

    public function activate(ScoringConfig $config): JsonResponse
    {
        DB::transaction(function () use ($config) {
            ScoringConfig::query()->where('is_active', true)->update(['is_active' => false]);
            $config->forceFill(['is_active' => true])->save();
        });

        return response()->json(['ok' => true]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'label' => ['required', 'string', 'max:255'],
            'year' => ['required', 'integer', 'between:2000,2100'],
            'group' => ['required', 'string', 'max:60'],
            'durationMin' => ['required', 'integer', 'min:1', 'max:600'],
            'composition' => ['required', 'array'],
            'composition.TWK' => ['required', 'integer', 'min:1'],
            'composition.TIU' => ['required', 'integer', 'min:1'],
            'composition.TKP' => ['required', 'integer', 'min:1'],
            'passing' => ['required', 'array'],
            'passing.TWK' => ['required', 'integer', 'min:0'],
            'passing.TIU' => ['required', 'integer', 'min:0'],
            'passing.TKP' => ['required', 'integer', 'min:0'],
            'passing.total' => ['required', 'integer', 'min:0'],
            'correctPoint' => ['required', 'integer'],
            'wrongPoint' => ['required', 'integer'],
            'tkpMin' => ['required', 'integer', 'min:0'],
            'tkpMax' => ['required', 'integer', 'gte:tkpMin'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'tkpReviewThreshold' => ['nullable', 'integer'],
            'paceSlowFactor' => ['nullable', 'numeric'],
            'paceFastFactor' => ['nullable', 'numeric'],
        ], ['composition.*.min' => 'Jumlah soal tiap komponen harus > 0.', 'durationMin.min' => 'Durasi harus > 0.']);

        $this->assertConsistent($data);

        return [
            'label' => $data['label'],
            'year' => $data['year'],
            'group' => $data['group'],
            'duration_min' => $data['durationMin'],
            'composition' => array_map('intval', array_intersect_key($data['composition'], array_flip(['TWK', 'TIU', 'TKP']))),
            'passing' => array_map('intval', array_intersect_key($data['passing'], array_flip(['TWK', 'TIU', 'TKP', 'total']))),
            'correct_point' => $data['correctPoint'],
            'wrong_point' => $data['wrongPoint'],
            'tkp_min' => $data['tkpMin'],
            'tkp_max' => $data['tkpMax'],
            'notes' => $data['notes'] ?? '',
            'tkp_review_threshold' => $data['tkpReviewThreshold'] ?? 4,
            'pace_slow_factor' => $data['paceSlowFactor'] ?? 1.5,
            'pace_fast_factor' => $data['paceFastFactor'] ?? 0.5,
        ];
    }

    /**
     * Aturan antarkolom (sama dengan src/shared/lib/scoringRules.ts): ambang tidak melebihi nilai maksimum,
     * bobot TKP min < maks, poin salah tidak melebihi poin benar.
     *
     * @param  array<string, mixed>  $data
     */
    private function assertConsistent(array $data): void
    {
        $errors = [];

        if ($data['correctPoint'] < 1) {
            $errors[] = 'Poin benar minimal 1.';
        }
        if ($data['wrongPoint'] > $data['correctPoint']) {
            $errors[] = 'Poin salah tidak boleh melebihi poin benar.';
        }
        if ($data['tkpMin'] >= $data['tkpMax']) {
            $errors[] = 'Bobot TKP minimum harus lebih kecil dari maksimum.';
        }
        $threshold = $data['tkpReviewThreshold'] ?? 4;
        if ($threshold < $data['tkpMin'] || $threshold > $data['tkpMax']) {
            $errors[] = 'Ambang Bank Kesalahan TKP harus bilangan bulat di rentang bobot TKP.';
        }
        $fast = (float) ($data['paceFastFactor'] ?? 0.5);
        $slow = (float) ($data['paceSlowFactor'] ?? 1.5);
        if ($fast <= 0 || $fast >= 1) {
            $errors[] = 'Faktor "cepat" harus di antara 0 dan 1.';
        }
        if ($slow <= 1 || $slow > 5) {
            $errors[] = 'Faktor "lambat" harus di antara 1 dan 5.';
        }

        $totalMax = 0;
        foreach (QuestionCategory::values() as $category) {
            $max = (int) $data['composition'][$category] * (int) ($category === QuestionCategory::Tkp->value ? $data['tkpMax'] : $data['correctPoint']);
            $totalMax += $max;
            if ((int) $data['passing'][$category] > $max) {
                $errors[] = "Ambang batas {$category} ({$data['passing'][$category]}) melebihi nilai maksimum ({$max}).";
            }
        }
        if ((int) $data['passing']['total'] > $totalMax) {
            $errors[] = "Ambang batas total ({$data['passing']['total']}) melebihi nilai maksimum ({$totalMax}).";
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(['config' => $errors]);
        }
    }
}
