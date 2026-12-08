<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\QuestionType;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\PackageResource;
use App\Models\Package;
use App\Models\Question;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class PackageController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return PackageResource::collection(Package::query()->orderBy('created_at')->orderBy('id')->get());
    }

    public function store(Request $request): PackageResource
    {
        return new PackageResource(Package::create($this->validated($request)));
    }

    public function update(Request $request, Package $package): PackageResource
    {
        $package->update($this->validated($request));

        return new PackageResource($package);
    }

    public function destroy(Package $package): JsonResponse
    {
        $package->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'kind' => ['required', Rule::in(['latihan', 'tryout'])],
            'questionIds' => ['required', 'array', 'min:1', 'max:300'],
            'questionIds.*' => ['string', 'distinct', Rule::exists('questions', 'id')],
            'durationMin' => ['nullable', 'integer', 'min:0', 'max:300'],
            'premium' => ['boolean'],
            'active' => ['boolean'],
        ], ['name.required' => 'Nama paket wajib diisi.', 'questionIds.required' => 'Pilih minimal 1 soal.', 'questionIds.min' => 'Pilih minimal 1 soal.']);

        // Bank Latihan dan Tryout dipisah agar soal tryout tidak bocor (sudah dilihat pembahasannya) lewat paket latihan.
        $mismatched = Question::query()->whereIn('id', $data['questionIds'])->where('type', '!=', $data['kind'])->orderBy('id')->pluck('id');
        if ($mismatched->isNotEmpty()) {
            $label = $data['kind'] === QuestionType::Tryout->value ? 'Tryout' : 'Latihan';
            throw ApiException::validation("Paket {$data['kind']} hanya boleh berisi soal jenis {$label}. Tidak cocok: {$mismatched->take(5)->implode(', ')}".($mismatched->count() > 5 ? ', …' : '').'.');
        }

        return [
            'name' => $data['name'],
            'description' => $data['description'] ?? '',
            'kind' => $data['kind'],
            'question_ids' => array_values($data['questionIds']),
            'duration_min' => ($data['durationMin'] ?? 0) ?: null,
            'is_premium' => (bool) ($data['premium'] ?? false),
            'is_active' => (bool) ($data['active'] ?? true),
        ];
    }
}
