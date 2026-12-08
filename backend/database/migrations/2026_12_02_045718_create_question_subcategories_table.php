<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Subkategori soal menjadi data ber-id (dropdown di Bank Soal, pengelompokan di menu Latihan),
 * dan soal mendapat "jenis" (latihan | tryout) untuk memisahkan bank Latihan dan Tryout.
 */
return new class extends Migration
{
    /**
     * Daftar baku subkategori per kategori.
     *
     * @var array<string, array<string, string>>
     */
    private const DEFAULTS = [
        'TWK' => [
            'twk-pancasila-uud' => 'Pancasila & UUD 1945',
            'twk-sejarah' => 'Sejarah',
            'twk-wawasan-nusantara' => 'Wawasan Nusantara',
            'twk-bela-negara' => 'Bela Negara',
            'twk-nilai-asn' => 'Nilai-nilai ASN',
        ],
        'TIU' => [
            'tiu-deret-angka' => 'Deret Angka',
            'tiu-aritmatika-sosial' => 'Aritmatika Sosial',
            'tiu-soal-cerita' => 'Soal Cerita',
            'tiu-peluang' => 'Peluang',
            'tiu-statistik' => 'Statistik',
        ],
        'TKP' => [
            'tkp-pelayanan-publik' => 'Pelayanan Publik',
            'tkp-budaya-organisasi' => 'Budaya Organisasi',
            'tkp-berakhlak' => 'berAKHLAK',
            'tkp-pengenalan-diri' => 'Pengenalan Diri',
            'tkp-anti-radikalisme' => 'Anti Radikalisme',
            'tkp-profesionalisme' => 'Profesionalisme',
        ],
    ];

    public function up(): void
    {
        Schema::create('question_subcategories', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('category', 8);
            $table->string('name', 120);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['category', 'name']);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->string('subcategory_id', 40)->nullable()->after('subcategory');
            $table->string('type', 16)->default('latihan')->after('subcategory_id');

            $table->foreign('subcategory_id')->references('id')->on('question_subcategories')->restrictOnDelete();
            $table->index(['category', 'type', 'subcategory_id']);
        });

        $now = now();
        foreach (self::DEFAULTS as $category => $subcategories) {
            $order = 0;
            foreach ($subcategories as $id => $name) {
                DB::table('question_subcategories')->insert([
                    'id' => $id, 'category' => $category, 'name' => $name, 'sort_order' => ++$order,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
        }

        // Soal lama: cocokkan nama subkategori teks bebas; yang tidak cocok dibuatkan subkategori baru agar tidak ada data hilang.
        $existing = DB::table('questions')->select('category', 'subcategory')->distinct()->get();
        foreach ($existing as $row) {
            $match = DB::table('question_subcategories')
                ->where('category', $row->category)
                ->whereRaw('lower(name) = ?', [Str::lower($row->subcategory)])
                ->value('id');

            if ($match === null) {
                $match = 'sub-'.Str::lower(Str::random(8));
                DB::table('question_subcategories')->insert([
                    'id' => $match, 'category' => $row->category, 'name' => $row->subcategory, 'sort_order' => 100,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }

            DB::table('questions')->where('category', $row->category)->where('subcategory', $row->subcategory)
                ->update(['subcategory_id' => $match]);
        }
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropForeign(['subcategory_id']);
            $table->dropIndex(['category', 'type', 'subcategory_id']);
            $table->dropColumn(['subcategory_id', 'type']);
        });

        Schema::dropIfExists('question_subcategories');
    }
};
