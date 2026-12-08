<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AnnouncementController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Announcement::query()->latest()->orderByDesc('id')->get()->map->toContract()->all());
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(Announcement::create($this->validated($request))->toContract());
    }

    public function update(Request $request, Announcement $announcement): JsonResponse
    {
        $announcement->update($this->validated($request));

        return response()->json($announcement->toContract());
    }

    public function destroy(Announcement $announcement): JsonResponse
    {
        $announcement->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:2000'],
            'kind' => ['required', Rule::in(['info', 'promo'])],
            'active' => ['boolean'],
        ], ['title.required' => 'Judul wajib diisi.']);

        return [
            'title' => $data['title'],
            'body' => $data['body'] ?? '',
            'kind' => $data['kind'],
            'is_active' => (bool) ($data['active'] ?? true),
        ];
    }
}
