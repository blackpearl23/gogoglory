<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\MediaFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Menu Media (PRD F3): unggah gambar soal → URL publik. Gambar dikompres di browser sebelum diunggah.
 */
class MediaController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(MediaFile::query()->latest()->get()->map->toContract()->all());
    }

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:500'],
        ], [
            'file.required' => 'Pilih file gambar.',
            'file.mimes' => 'Format gambar harus jpg, png, atau webp.',
            'file.max' => 'Ukuran gambar maksimal 500 KB (setelah dikompres).',
        ]);
        $file = $request->file('file');
        $id = 'med-'.Str::lower((string) Str::ulid());
        $path = $file->storeAs('media', $id.'.'.$file->extension(), 'public');

        $media = MediaFile::query()->create([
            'id' => $id,
            'path' => $path,
            'file_name' => Str::limit($file->getClientOriginalName(), 180, ''),
            'size' => $file->getSize(),
            'uploaded_by' => $request->user()->id,
        ]);

        return response()->json($media->toContract());
    }

    public function destroy(MediaFile $media): JsonResponse
    {
        Storage::disk('public')->delete($media->path);
        $media->delete();

        return response()->json(['ok' => true]);
    }
}
