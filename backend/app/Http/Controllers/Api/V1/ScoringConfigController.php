<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\QuestionCategory;
use App\Enums\QuestionType;
use App\Http\Controllers\Controller;
use App\Models\Question;
use App\Models\ScoringConfig;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScoringConfigController extends Controller
{
    public function active(Request $request): JsonResponse
    {
        $config = ScoringConfig::active();
        $counts = Question::query()->live()->ofType(QuestionType::Tryout)->accessibleTo($request->user())
            ->selectRaw('category, count(*) as aggregate')
            ->groupBy('category')
            ->pluck('aggregate', 'category');

        return response()->json([
            'config' => $config->toContract(),
            'available' => collect(QuestionCategory::values())->mapWithKeys(fn (string $category) => [
                $category => min((int) ($config->composition[$category] ?? 0), (int) ($counts[$category] ?? 0)),
            ])->all(),
        ]);
    }
}
