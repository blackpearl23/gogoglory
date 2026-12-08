<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\MaterialResource;
use App\Models\Material;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class MaterialController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return MaterialResource::collection(Material::query()->latest()->orderBy('id')->get());
    }

    public function store(Request $request): MaterialResource
    {
        $attributes = $this->validated($request);
        $attributes['slug'] = Str::slug(Str::limit($attributes['title'], 60, '')).'-'.Str::lower(Str::random(4));

        return new MaterialResource(Material::create($attributes));
    }

    public function update(Request $request, Material $material): MaterialResource
    {
        $material->update($this->validated($request));

        return new MaterialResource($material);
    }

    public function destroy(Material $material): JsonResponse
    {
        $material->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $structured = in_array($request->input('category'), Material::STRUCTURED_CATEGORIES, true);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'category' => ['required', Rule::in(Material::CATEGORIES)],
            'subcategory' => $structured
                ? ['required', Rule::in(Material::TRACKS)]
                : ['nullable', 'string', 'max:120'],
            'theme' => ['nullable', 'string', 'max:120'],
            'level' => ['required', Rule::in(['Mudah', 'Sedang', 'Sulit'])],
            'premium' => ['boolean'],
            'source' => ['nullable', 'string', 'max:255'],
            'readMinutes' => ['required', 'integer', 'min:1', 'max:240'],
            'content' => ['required', 'string', 'max:200000'],
        ], [
            'title.required' => 'Judul wajib diisi.',
            'content.required' => 'Isi materi wajib diisi.',
            'subcategory.required' => 'Pilih subkategori Materi atau Quick Win.',
            'subcategory.in' => 'Pilih subkategori Materi atau Quick Win.',
        ]);

        return [
            'title' => $data['title'],
            'category' => $data['category'],
            'subcategory' => trim($data['subcategory'] ?? ''),
            'theme' => trim($data['theme'] ?? ''),
            'level' => $data['level'],
            'is_premium' => (bool) ($data['premium'] ?? false),
            'source' => $data['source'] ?? '',
            'read_minutes' => $data['readMinutes'],
            'content' => $data['content'],
        ];
    }
}
