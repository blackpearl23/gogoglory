<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AnalyticsEvent;
use App\Models\AppSetting;
use App\Models\Faq;
use App\Models\LegalDocument;
use App\Models\User;
use App\Services\Account\AccountDeletionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/**
 * Admin: FAQ & kontak bantuan (F4), dokumen legal & penghapusan akun (F5), funnel & Web Vitals (F6).
 */
class SupportAdminController extends Controller
{
    // ───────── FAQ ─────────

    public function faqs(): JsonResponse
    {
        return response()->json(Faq::query()->orderBy('sort_order')->get()->map->toContract()->all());
    }

    public function storeFaq(Request $request): JsonResponse
    {
        return response()->json(Faq::query()->create($this->faqData($request))->toContract());
    }

    public function updateFaq(Request $request, Faq $faq): JsonResponse
    {
        $faq->update($this->faqData($request));

        return response()->json($faq->toContract());
    }

    public function destroyFaq(Faq $faq): JsonResponse
    {
        $faq->delete();

        return response()->json(['ok' => true]);
    }

    /**
     * @return array<string, mixed>
     */
    private function faqData(Request $request): array
    {
        $data = $request->validate([
            'category' => ['required', Rule::in(Faq::CATEGORIES)],
            'question' => ['required', 'string', 'max:255'],
            'answer' => ['required', 'string', 'max:5000'],
            'sortOrder' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'active' => ['boolean'],
        ], ['question.required' => 'Pertanyaan wajib diisi.', 'answer.required' => 'Jawaban wajib diisi.', 'category.*' => 'Kategori FAQ tidak valid.']);

        return [
            'category' => $data['category'],
            'question' => trim($data['question']),
            'answer_md' => trim($data['answer']),
            'sort_order' => $data['sortOrder'] ?? (int) Faq::query()->max('sort_order') + 1,
            'active' => $data['active'] ?? true,
        ];
    }

    public function supportSettings(): JsonResponse
    {
        return response()->json([
            'whatsapp' => AppSetting::get('support_whatsapp', (string) config('gogoglory.support.whatsapp')),
            'hours' => AppSetting::get('support_hours', (string) config('gogoglory.support.hours')),
        ]);
    }

    public function updateSupportSettings(Request $request): JsonResponse
    {
        $data = $request->validate(['whatsapp' => ['required', 'string', 'max:20'], 'hours' => ['required', 'string', 'max:120']], ['hours.required' => 'Jam layanan wajib diisi.']);
        // Format internasional tanpa "+" dan tanpa 0 di depan: 0812… → 62812….
        $number = preg_replace('/^0/', '62', preg_replace('/\D/', '', $data['whatsapp']) ?? '') ?? '';
        if (! preg_match('/^62\d{8,13}$/', $number)) {
            throw ApiException::validation('Nomor WhatsApp tidak valid. Contoh: 6281288312512.');
        }
        AppSetting::put('support_whatsapp', $number, $request->user()->id);
        AppSetting::put('support_hours', trim($data['hours']), $request->user()->id);

        return $this->supportSettings();
    }

    // ───────── Legal ─────────

    public function legalVersions(string $type): JsonResponse
    {
        abort_unless(in_array($type, LegalDocument::TYPES, true), 404);

        return response()->json(LegalDocument::query()->where('type', $type)->orderByDesc('version')->get()->map->toContract()->all());
    }

    /**
     * Tanpa naik versi: koreksi kecil (peserta tidak diminta setuju ulang). Naik versi: wajib ringkasan perubahan.
     */
    public function updateLegal(Request $request, string $type): JsonResponse
    {
        abort_unless(in_array($type, LegalDocument::TYPES, true), 404);
        $data = $request->validate([
            'content' => ['required', 'string', 'max:100000'],
            'changeSummary' => ['nullable', 'string', 'max:2000'],
            'newVersion' => ['boolean'],
        ], ['content.required' => 'Isi dokumen wajib diisi.']);
        $current = LegalDocument::current($type);
        $summary = trim((string) ($data['changeSummary'] ?? ''));

        if (($data['newVersion'] ?? false) || ! $current) {
            if ($summary === '') {
                throw ApiException::validation('Ringkasan perubahan wajib diisi saat menaikkan versi.');
            }
            $doc = LegalDocument::query()->create([
                'type' => $type,
                'version' => ($current?->version ?? 0) + 1,
                'content_md' => $data['content'],
                'change_summary' => $summary,
                'effective_at' => now(),
            ]);

            return response()->json($doc->toContract());
        }

        $current->update(['content_md' => $data['content'], 'change_summary' => $summary !== '' ? $summary : $current->change_summary]);

        return response()->json($current->toContract());
    }

    /**
     * Hapus permanen lebih cepat atas permintaan tertulis pengguna (hanya akun yang sudah meminta penghapusan).
     */
    public function purgeUser(Request $request, User $user, AccountDeletionService $deletion): JsonResponse
    {
        $data = $request->validate(['note' => ['required', 'string', 'max:500']], ['note.required' => 'Catat dasar permintaan tertulis pengguna untuk jejak audit.']);
        if (! $user->deletion_requested_at || $user->anonymized_at) {
            throw ApiException::validation('Hanya akun yang meminta penghapusan yang bisa dihapus permanen.');
        }
        $deletion->anonymize($user, $request->user(), trim($data['note']));

        return response()->json(['ok' => true]);
    }

    // ───────── Analitik ─────────

    public function analytics(Request $request): JsonResponse
    {
        $days = (int) $request->query('days') === 30 ? 30 : 7;
        $events = AnalyticsEvent::query()->where('created_at', '>=', now()->subDays($days))->get(['name', 'user_id', 'anon_id', 'props']);
        $distinct = fn (string $name) => $events->where('name', $name)->map(fn (AnalyticsEvent $e) => $e->user_id ? "u{$e->user_id}" : ($e->anon_id ? "a{$e->anon_id}" : null))->filter()->unique()->count();

        $steps = collect([
            ['key' => 'landing_view', 'label' => 'Buka landing'],
            ['key' => 'signup_completed', 'label' => 'Daftar'],
            ['key' => 'first_attempt_submitted', 'label' => 'Attempt pertama'],
            ['key' => 'paywall_view', 'label' => 'Lihat paywall'],
            ['key' => 'payment_paid', 'label' => 'Bayar'],
        ])->map(fn (array $s) => [...$s, 'count' => $distinct($s['key'])]);
        $steps = $steps->map(fn (array $s, int $i) => [...$s, 'pctOfPrev' => $i === 0 || ! $steps[$i - 1]['count'] ? null : (int) round($s['count'] / $steps[$i - 1]['count'] * 100)]);

        $good = ['LCP' => 2500, 'INP' => 200, 'CLS' => 0.1];
        $vitals = $events->where('name', 'web_vital')
            ->filter(fn (AnalyticsEvent $e) => isset($good[$e->props['metric'] ?? '']) && is_numeric($e->props['value'] ?? null))
            ->groupBy(fn (AnalyticsEvent $e) => $e->props['metric'].'|'.($e->props['page'] ?? '/'))
            ->map(function (Collection $group, string $key) use ($good) {
                [$metric, $page] = explode('|', $key, 2);
                $values = $group->map(fn (AnalyticsEvent $e) => (float) $e->props['value'])->sort()->values();
                $p75 = $values[max(0, (int) ceil($values->count() * 0.75) - 1)];

                return ['metric' => $metric, 'page' => $page, 'p75' => $metric === 'CLS' ? round($p75, 3) : (int) round($p75), 'samples' => $values->count(), 'good' => $p75 < $good[$metric]];
            })->sortBy(['page', 'metric'])->values();

        return response()->json(['days' => $days, 'steps' => $steps->values()->all(), 'vitals' => $vitals->all()]);
    }
}
