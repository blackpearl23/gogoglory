<?php

namespace Database\Seeders;

use App\Models\Announcement;
use App\Models\Material;
use App\Models\Package;
use App\Models\Question;
use App\Models\QuestionSubcategory;
use App\Models\ScoringConfig;
use Illuminate\Database\Seeder;

/**
 * Konten awal (aman untuk produksi): konfigurasi SKD baseline, bank soal contoh, materi, paket.
 * Bank soal & materi diekspor dari frontend (src/mocks) dengan `npm run export:seed`.
 */
class ContentSeeder extends Seeder
{
    public function run(): void
    {
        $config = ScoringConfig::query()->updateOrCreate(['id' => 'cfg-2024-umum'], [
            'year' => 2024,
            'label' => 'SKD CPNS 2024 — Umum',
            'group' => 'Umum',
            'duration_min' => 100,
            'composition' => ['TWK' => 30, 'TIU' => 35, 'TKP' => 45],
            'passing' => ['TWK' => 65, 'TIU' => 80, 'TKP' => 166, 'total' => 311],
            'correct_point' => 5,
            'wrong_point' => 0,
            'tkp_min' => 1,
            'tkp_max' => 5,
            'notes' => 'Baseline dari KepmenPANRB No. 321/2024. Perbarui setelah aturan resmi seleksi 2026 terbit.',
        ]);
        if (! ScoringConfig::query()->where('is_active', true)->exists()) {
            $config->forceFill(['is_active' => true])->save();
        }

        foreach ($this->json('question_subcategories.json') as $i => $s) {
            QuestionSubcategory::query()->updateOrCreate(['id' => $s['id']], [
                'category' => $s['category'],
                'name' => $s['name'],
                'sort_order' => $i + 1,
            ]);
        }

        foreach ($this->json('questions.json') as $q) {
            Question::query()->updateOrCreate(['id' => $q['id']], [
                'category' => $q['category'],
                'subcategory' => $q['subcategory'],
                'subcategory_id' => $q['subcategoryId'],
                'type' => $q['type'],
                'level' => $q['level'],
                'text' => $q['text'],
                'options' => $q['options'],
                'answer' => $q['answer'] ?? null,
                'explanation' => $q['explanation'],
                'reference' => $q['reference'],
                'is_premium' => $q['premium'],
                'is_active' => $q['active'],
                'is_reviewed' => $q['reviewed'],
            ]);
        }

        foreach ($this->json('materials.json') as $m) {
            Material::query()->updateOrCreate(['id' => $m['id']], [
                'slug' => $m['slug'],
                'title' => $m['title'],
                'category' => $m['category'],
                'subcategory' => $m['subcategory'],
                'theme' => $m['theme'] ?? '',
                'level' => $m['level'],
                'is_premium' => $m['premium'],
                'source' => $m['source'],
                'read_minutes' => $m['readMinutes'],
                'content' => $m['content'],
            ]);
        }

        $reviewed = Question::query()->where('is_reviewed', true)->where('type', 'tryout')->orderBy('id')->pluck('id')->all();
        foreach ($this->packages($reviewed) as $id => $package) {
            Package::query()->updateOrCreate(['id' => $id], $package);
        }

        if (Announcement::query()->doesntExist()) {
            Announcement::create(['kind' => 'promo', 'is_active' => true, 'title' => 'Akses penuh 1 tahun cuma Rp10.000', 'body' => 'Buka seluruh bank soal, tryout, dan pembahasan lengkap sampai hari ujian.']);
            Announcement::create(['kind' => 'info', 'is_active' => true, 'title' => 'Pendaftaran CPNS 2026 sedang berlangsung', 'body' => 'Pastikan berkasmu lengkap dan cek batas akhir resmi di portal SSCASN. Sambil menunggu, rutin latihan minimal 20 soal per hari.']);
        }
    }

    /**
     * @param  list<string>  $reviewed
     * @return array<string, array<string, mixed>>
     */
    private function packages(array $reviewed): array
    {
        $p = fn (string $name, string $description, string $kind, array $ids, ?int $duration, bool $premium) => [
            'name' => $name, 'description' => $description, 'kind' => $kind, 'question_ids' => $ids,
            'duration_min' => $duration, 'is_premium' => $premium, 'is_active' => true,
        ];

        return [
            'pk-twk-dasar' => $p('Latihan TWK Dasar', 'Pancasila, UUD 1945, Bhinneka Tunggal Ika, dan nilai ASN.', 'latihan', ['twk-01', 'twk-02', 'twk-04', 'twk-05', 'twk-10', 'twk-14'], 8, false),
            'pk-tiu-dasar' => $p('Latihan TIU Campuran Dasar', 'Deret, analogi, silogisme, dan berhitung cepat.', 'latihan', ['tiu-01', 'tiu-02', 'tiu-04', 'tiu-05', 'tiu-10'], 8, false),
            'pk-tkp-dasar' => $p('Latihan TKP Pelayanan & Sosial Budaya', 'Situasi pelayanan publik, jejaring kerja, dan adaptasi budaya.', 'latihan', ['tkp-01', 'tkp-02', 'tkp-04', 'tkp-08', 'tkp-10'], 8, false),
            'pk-twk-lanjut' => $p('Latihan TWK Lanjutan', 'Sejarah pergerakan, wawasan nusantara, bela negara, dan integritas.', 'latihan', ['twk-07', 'twk-08', 'twk-11', 'twk-13'], 6, true),
            'pk-tiu-numerik' => $p('Latihan TIU Numerik Intensif', 'Perbandingan, aritmetika sosial, soal cerita, dan statistika.', 'latihan', ['tiu-07', 'tiu-08', 'tiu-11', 'tiu-13', 'tiu-14'], 10, true),
            'pk-tkp-lanjut' => $p('Latihan TKP Profesionalisme & Anti Radikalisme', 'Situasi sulit dengan opsi yang mirip.', 'latihan', ['tkp-05', 'tkp-07', 'tkp-11', 'tkp-13', 'tkp-14'], 8, true),
            'pk-to-mini-1' => $p('Tryout Mini Gratis #1', 'Soal campuran TWK, TIU, dan TKP dari bank Tryout untuk mencoba suasana CAT.', 'tryout', ['twk-03', 'twk-15', 'tiu-03', 'tiu-09', 'tiu-12', 'tkp-03', 'tkp-15'], 7, false),
            'pk-to-premium-1' => $p('Tryout Premium #1', 'Seluruh bank soal Tryout yang sudah direview. Komposisi seimbang.', 'tryout', $reviewed, 15, true),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function json(string $file): array
    {
        return json_decode((string) file_get_contents(database_path("seeders/data/{$file}")), true, flags: JSON_THROW_ON_ERROR);
    }
}
