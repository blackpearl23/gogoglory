<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\QuestionCategory;
use App\Enums\QuestionType;
use App\Http\Controllers\Controller;
use App\Models\Question;
use App\Models\QuestionSubcategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PracticeController extends Controller
{
    /**
     * Subkategori latihan beserta jumlah soal jenis Latihan yang tayang.
     */
    public function subcategories(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['nullable', Rule::enum(QuestionCategory::class)],
        ]);
        $category = $data['category'] ?? null;
        $premium = $request->user()->isPremium();

        $counts = Question::query()
            ->live()
            ->ofType(QuestionType::Latihan)
            ->when($category, fn ($query) => $query->where('category', $category))
            ->selectRaw('subcategory_id, count(*) as total, sum(case when is_premium then 1 else 0 end) as premium_total')
            ->groupBy('subcategory_id')
            ->get()
            ->keyBy('subcategory_id');

        $subcategories = QuestionSubcategory::query()
            ->when($category, fn ($query) => $query->where('category', $category))
            ->ordered()
            ->get();

        return response()->json($subcategories->map(function (QuestionSubcategory $subcategory) use ($counts, $premium) {
            $total = (int) ($counts[$subcategory->id]->total ?? 0);
            $locked = $premium ? 0 : (int) ($counts[$subcategory->id]->premium_total ?? 0);

            return [
                ...$subcategory->toContract(),
                'questionCount' => $total - $locked,
                'lockedCount' => $locked,
            ];
        })->all());
    }
}
