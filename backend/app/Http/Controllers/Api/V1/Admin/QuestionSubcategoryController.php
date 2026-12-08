<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\QuestionCategory;
use App\Http\Controllers\Controller;
use App\Models\QuestionSubcategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class QuestionSubcategoryController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(
            QuestionSubcategory::query()->ordered()->get()->map(fn (QuestionSubcategory $subcategory) => $subcategory->toContract())->all()
        );
    }

    /**
     * Tambah subkategori baru dari form Bank Soal ("+ Tambah subkategori").
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['required', Rule::enum(QuestionCategory::class)],
            'name' => [
                'required', 'string', 'max:120',
                Rule::unique('question_subcategories', 'name')->where('category', $request->input('category')),
            ],
        ], [
            'name.required' => 'Nama subkategori wajib diisi.',
            'name.unique' => 'Subkategori dengan nama ini sudah ada.',
        ]);

        $subcategory = QuestionSubcategory::create([
            'id' => 'sub-'.Str::lower(Str::random(10)),
            'category' => $data['category'],
            'name' => trim($data['name']),
            'sort_order' => (int) QuestionSubcategory::query()->where('category', $data['category'])->max('sort_order') + 1,
        ]);

        return response()->json($subcategory->toContract(), 201);
    }
}
