<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\PremiumPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Konfigurasi paket Premium: harga, jangka waktu akses, deskripsi, kalimat iklan, keunggulan, label.
 * Tagihan yang sudah dibuat tidak berubah karena nama, durasi & harga disalin ke transaksi.
 */
class PlanController extends Controller
{
    /**
     * Publik: paket aktif untuk halaman utama, Harga, dan Premium.
     */
    public function publicIndex(): JsonResponse
    {
        return response()->json(PremiumPlan::query()->where('active', true)->orderBy('sort_order')->get()->map->toContract()->all());
    }

    public function index(): JsonResponse
    {
        return response()->json(PremiumPlan::query()->orderBy('sort_order')->get()->map->toContract()->all());
    }

    public function update(Request $request, PremiumPlan $plan): JsonResponse
    {
        $paid = $plan->isPaid();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:40'],
            'price' => ['required', 'integer', ...($paid ? ['min:1000', 'max:1000000'] : ['in:0'])],
            'durationDays' => ['required', 'integer', ...($paid ? ['min:1', 'max:730'] : ['in:0'])],
            'description' => ['nullable', 'string', 'max:300'],
            'tagline' => ['required', 'string', 'max:140'],
            'features' => ['nullable', 'array', 'max:8'],
            'features.*' => ['nullable', 'string', 'max:80'],
            'badge' => ['nullable', 'string', 'max:30'],
            'highlight' => ['boolean'],
            'sortOrder' => ['nullable', 'integer', 'min:-100', 'max:100'],
            'active' => ['boolean'],
        ], [
            'name.required' => 'Nama paket wajib diisi (maks 40 karakter).',
            'price.min' => 'Harga harus Rp1.000–Rp1.000.000.',
            'price.max' => 'Harga harus Rp1.000–Rp1.000.000.',
            'price.in' => 'Paket Free harus tetap gratis tanpa masa aktif.',
            'durationDays.min' => 'Jangka waktu akses harus 1–730 hari.',
            'durationDays.max' => 'Jangka waktu akses harus 1–730 hari.',
            'durationDays.in' => 'Paket Free harus tetap gratis tanpa masa aktif.',
            'tagline.required' => 'Kalimat iklan wajib diisi (maks 140 karakter).',
            'features.max' => 'Maksimal 8 keunggulan, masing-masing 80 karakter.',
            'features.*.max' => 'Maksimal 8 keunggulan, masing-masing 80 karakter.',
        ]);

        // Paket Free selalu aktif; minimal satu paket berbayar tetap bisa dibeli.
        $active = $paid ? (bool) ($data['active'] ?? true) : true;
        if ($paid && ! $active && ! PremiumPlan::query()->purchasable()->whereKeyNot($plan->id)->exists()) {
            throw ApiException::validation('Minimal satu paket berbayar harus aktif.');
        }

        $plan->update([
            'name' => trim($data['name']),
            'price' => $data['price'],
            'duration_days' => $data['durationDays'],
            'description' => trim((string) ($data['description'] ?? '')),
            'tagline' => trim($data['tagline']),
            'features' => array_values(array_filter(array_map(fn ($f) => trim((string) $f), $data['features'] ?? []))),
            'badge' => trim((string) ($data['badge'] ?? '')),
            'highlight' => (bool) ($data['highlight'] ?? false),
            'sort_order' => $data['sortOrder'] ?? $plan->sort_order,
            'active' => $active,
        ]);

        return response()->json($plan->toContract());
    }
}
