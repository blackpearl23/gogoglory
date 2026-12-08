<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AttemptStatus;
use App\Enums\QuestionCategory;
use App\Http\Controllers\Controller;
use App\Models\Attempt;
use App\Models\Package;
use App\Models\Question;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PackageController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $packages = Package::query()
            ->active()
            ->when($request->query('type'), fn ($query, $type) => $query->where('kind', $type))
            ->orderBy('is_premium')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $liveCategories = Question::query()->live()
            ->whereIn('id', $packages->pluck('question_ids')->flatten()->unique())
            ->pluck('category', 'id');

        $attempts = $user->attempts()
            ->whereIn('package_id', $packages->pluck('id'))
            ->get(['id', 'package_id', 'status', 'total', 'max_total', 'finished_at'])
            ->groupBy('package_id');

        return response()->json($packages->map(function (Package $package) use ($user, $liveCategories, $attempts) {
            $categories = collect($package->question_ids)->map(fn (string $id) => $liveCategories->get($id))->filter();
            $mine = $attempts->get($package->id, collect());
            $lastDone = $mine->where('status', AttemptStatus::Submitted)->sortByDesc('finished_at')->first();

            return [
                'id' => $package->id,
                'name' => $package->name,
                'description' => $package->description,
                'kind' => $package->kind,
                'questionCount' => $categories->count(),
                'composition' => collect(QuestionCategory::cases())->mapWithKeys(fn (QuestionCategory $c) => [
                    $c->value => $categories->filter(fn (QuestionCategory $category) => $category === $c)->count(),
                ])->all(),
                'durationMin' => $package->duration_min,
                'premium' => $package->is_premium,
                'locked' => $package->isLockedFor($user),
                'inProgressAttemptId' => $mine->first(fn (Attempt $attempt) => ! $attempt->isSubmitted())?->id,
                'lastScore' => $lastDone ? ['total' => $lastDone->total, 'maxTotal' => $lastDone->max_total] : null,
            ];
        })->values());
    }
}
