<?php

namespace App\Services\Import;

use App\Models\ImportBatch;
use App\Models\ImportRow;
use App\Models\Package;
use App\Models\Question;
use App\Models\QuestionSubcategory;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Impor soal massal via CSV (PRD F3). Aturan sama dengan src/shared/lib/csvImport.ts.
 *
 * Alur: teks → baris & sel (RFC 4180, pemisah , atau ;) → header dipetakan ke field (tidak peka huruf besar/spasi,
 * alias diterima) → tiap baris divalidasi seperti form "Soal baru" → pratinjau → commit hanya baris lolos,
 * dalam satu transaksi. Soal hasil impor selalu berstatus Perlu review.
 */
class QuestionCsvImporter
{
    private const KEYS = ['a', 'b', 'c', 'd', 'e'];

    public const COLUMNS = [
        'kode_soal', 'kategori', 'subkategori', 'jenis', 'level', 'akses', 'teks_soal',
        'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'kunci',
        'bobot_a', 'bobot_b', 'bobot_c', 'bobot_d', 'bobot_e',
        'pembahasan', 'pembahasan_a', 'pembahasan_b', 'pembahasan_c', 'pembahasan_d', 'pembahasan_e',
        'referensi', 'gambar_soal', 'tag',
    ];

    private const REQUIRED = ['kategori', 'subkategori', 'jenis', 'level', 'akses', 'teks_soal', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'pembahasan'];

    private const ALIASES = [
        'soal' => 'teks_soal', 'pertanyaan' => 'teks_soal', 'teks' => 'teks_soal',
        'jawaban' => 'kunci', 'kunci_jawaban' => 'kunci',
        'kode' => 'kode_soal', 'id_soal' => 'kode_soal',
        'category' => 'kategori', 'sub_kategori' => 'subkategori', 'subcategory' => 'subkategori',
        'tipe' => 'jenis', 'type' => 'jenis', 'tingkat' => 'level', 'tingkat_kesulitan' => 'level', 'access' => 'akses',
        'penjelasan' => 'pembahasan', 'explanation' => 'pembahasan', 'sumber' => 'referensi', 'reference' => 'referensi',
        'gambar' => 'gambar_soal', 'image' => 'gambar_soal', 'tags' => 'tag',
    ];

    private const LEVELS = ['mudah' => 'Mudah', 'sedang' => 'Sedang', 'sulit' => 'Sulit'];

    private const EXAMPLES = [
        [
            'TWK-UUD-001', 'TWK', 'Pancasila & UUD 1945', 'latihan', 'Mudah', 'free',
            'Ketentuan "Negara Indonesia adalah negara hukum" tercantum dalam UUD NRI 1945 …',
            'Pasal 1 ayat (1)', 'Pasal 1 ayat (2)', 'Pasal 1 ayat (3)', 'Pasal 27 ayat (1)', 'Pasal 28D ayat (1)', 'C',
            '', '', '', '', '',
            'Pasal 1 ayat (3) menegaskan bahwa Indonesia adalah negara hukum.', '', '', '', '', '',
            'UUD NRI 1945 Pasal 1', '', 'konstitusi|negara-hukum',
        ],
        [
            'TKP-PEL-001', 'TKP', 'Pelayanan Publik', 'latihan', 'Sedang', 'free',
            'Seorang warga marah di loket karena antrean lambat. Sikap Anda …',
            'Meminta warga menunggu', 'Mendengarkan lalu menjelaskan kendala dan memberi solusi', 'Memanggil atasan', 'Menyuruh warga datang besok', 'Mempercepat layanan untuk warga itu saja', '',
            '2', '5', '3', '1', '4',
            'Opsi B paling menunjukkan empati sekaligus memberi solusi tanpa melanggar aturan antrean.',
            'Pasif, masalah tidak selesai.', 'Empati + solusi: bobot tertinggi.', 'Melempar tanggung jawab terlalu cepat.', 'Menolak melayani.', 'Tidak adil bagi warga lain.',
            'Permen PANRB tentang Standar Pelayanan', '', 'pelayanan|empati',
        ],
    ];

    public function template(): string
    {
        return "\u{FEFF}".$this->toCsv([self::COLUMNS, ...self::EXAMPLES]);
    }

    /**
     * Baca file: pemisah, header, kolom tak dikenal/hilang, dan baris yang sudah dipetakan.
     *
     * @return array{delimiter: string, unknown: list<string>, missing: list<string>, rows: list<array{row: int, data: array<string, mixed>}>}
     */
    public function read(string $text): array
    {
        $text = preg_replace('/^\x{FEFF}/u', '', $text) ?? $text;
        $delimiter = $this->detectDelimiter($text);
        $table = $this->parse($text, $delimiter);
        $rawHeaders = $table[0] ?? [];
        $headers = array_map(fn (string $h) => $this->normalizeHeader($h), $rawHeaders);
        $unknown = [];
        foreach ($rawHeaders as $i => $raw) {
            if ($headers[$i] !== '' && ! in_array($headers[$i], self::COLUMNS, true)) {
                $unknown[] = trim($raw);
            }
        }
        $missing = array_values(array_diff(self::REQUIRED, $headers));

        $rows = [];
        foreach (array_slice($table, 1) as $i => $cells) {
            $get = function (string $column) use ($headers, $cells): string {
                $index = array_search($column, $headers, true);

                return $index === false ? '' : $this->clean($cells[$index] ?? '');
            };
            $rows[] = [
                'row' => $i + 2,
                'data' => [
                    'externalCode' => $get('kode_soal'),
                    'category' => mb_strtoupper($get('kategori')),
                    'subcategory' => $get('subkategori'),
                    'type' => mb_strtolower($get('jenis')),
                    'level' => $get('level'),
                    'access' => mb_strtolower($get('akses')),
                    'text' => $get('teks_soal'),
                    'options' => array_map(fn (string $k) => $get("opsi_{$k}"), self::KEYS),
                    'answer' => mb_strtoupper($get('kunci')),
                    'scores' => array_map(fn (string $k) => $get("bobot_{$k}"), self::KEYS),
                    'explanation' => $get('pembahasan'),
                    'optionExplanations' => array_map(fn (string $k) => $get("pembahasan_{$k}"), self::KEYS),
                    'reference' => $get('referensi'),
                    'imageUrl' => $get('gambar_soal'),
                    'tags' => array_values(array_filter(array_map('trim', explode('|', $get('tag'))), fn (string $t) => $t !== '')),
                ],
            ];
        }

        return ['delimiter' => $delimiter, 'unknown' => $unknown, 'missing' => $missing, 'rows' => $rows];
    }

    /**
     * @param  list<array{row: int, data: array<string, mixed>}>  $rows
     * @return list<array{row: int, status: string, messages: list<string>, data: array<string, mixed>}>
     */
    public function validate(array $rows, string $mode, bool $autoCreateSubcategory): array
    {
        $subcategories = QuestionSubcategory::query()->get(['category', 'name'])
            ->map(fn (QuestionSubcategory $s) => ['category' => $s->category->value, 'name' => mb_strtolower($s->name)]);
        $codes = Question::query()->whereNotNull('external_code')->pluck('external_code')->map(fn (string $c) => mb_strtoupper($c))->flip();
        $texts = Question::query()->pluck('text')->map(fn (string $t) => $this->normalizeText($t))->flip();
        $seen = collect($rows)->pluck('data.externalCode')->filter()->map(fn (string $c) => mb_strtoupper($c))->countBy();

        return array_map(function (array $row) use ($subcategories, $codes, $texts, $seen, $mode, $autoCreateSubcategory) {
            $d = $row['data'];
            $errors = [];
            $warnings = [];
            $validCategory = in_array($d['category'], ['TWK', 'TIU', 'TKP'], true);

            if ($d['category'] === '') {
                $errors[] = 'Kolom kategori kosong.';
            } elseif (! $validCategory) {
                $errors[] = "Kategori \"{$d['category']}\" tidak dikenal (TWK/TIU/TKP).";
            }
            if ($d['subcategory'] === '') {
                $errors[] = 'Kolom subkategori kosong.';
            } elseif ($validCategory) {
                $name = mb_strtolower($d['subcategory']);
                $own = $subcategories->contains(fn ($s) => $s['category'] === $d['category'] && $s['name'] === $name);
                $other = $subcategories->first(fn ($s) => $s['category'] !== $d['category'] && $s['name'] === $name);
                if (! $own && $other) {
                    $errors[] = "Subkategori \"{$d['subcategory']}\" milik kategori {$other['category']}.";
                } elseif (! $own && ! $autoCreateSubcategory) {
                    $errors[] = "Subkategori \"{$d['subcategory']}\" belum ada. Centang \"buat subkategori otomatis\" atau tambahkan dulu di admin.";
                } elseif (! $own) {
                    $warnings[] = "Subkategori \"{$d['subcategory']}\" akan dibuat.";
                }
            }
            if ($d['type'] === '') {
                $errors[] = 'Kolom jenis kosong.';
            } elseif (! in_array($d['type'], ['latihan', 'tryout'], true)) {
                $errors[] = "Jenis \"{$d['type']}\" tidak dikenal (latihan/tryout).";
            }
            if ($d['level'] === '') {
                $errors[] = 'Kolom level kosong.';
            } elseif (! isset(self::LEVELS[mb_strtolower($d['level'])])) {
                $errors[] = "Level \"{$d['level']}\" tidak dikenal (Mudah/Sedang/Sulit).";
            }
            if ($d['access'] === '') {
                $errors[] = 'Kolom akses kosong.';
            } elseif (! in_array($d['access'], ['free', 'premium'], true)) {
                $errors[] = "Akses \"{$d['access']}\" tidak dikenal (free/premium).";
            }
            if ($d['text'] === '') {
                $errors[] = 'Teks soal kosong.';
            } elseif (mb_strlen($d['text']) > 5000) {
                $errors[] = 'Teks soal lebih dari 5.000 karakter.';
            }
            foreach ($d['options'] as $i => $option) {
                $key = mb_strtoupper(self::KEYS[$i]);
                if ($option === '') {
                    $errors[] = "Opsi {$key} kosong.";
                } elseif (mb_strlen($option) > 1000) {
                    $errors[] = "Opsi {$key} lebih dari 1.000 karakter.";
                }
            }
            if ($d['explanation'] === '') {
                $errors[] = 'Pembahasan kosong.';
            } elseif (mb_strlen($d['explanation']) < 30) {
                $warnings[] = 'Pembahasan kurang dari 30 karakter.';
            }

            if ($d['category'] === 'TKP') {
                $numbers = array_map(fn (string $s) => preg_match('/^\d+$/', $s) ? (int) $s : null, $d['scores']);
                if (in_array('', $d['scores'], true)) {
                    $errors[] = 'TKP: kelima bobot wajib diisi.';
                } elseif (collect($numbers)->contains(fn ($n) => $n === null || $n < 1 || $n > 5)) {
                    $errors[] = 'TKP: bobot harus bilangan bulat 1–5.';
                } elseif (count(array_unique($numbers)) !== 5) {
                    $errors[] = 'TKP: kelima bobot harus berbeda (tepat satu bernilai 5).';
                }
                if ($d['answer'] !== '') {
                    $warnings[] = 'TKP tidak memakai kunci; kolom kunci diabaikan.';
                }
            } elseif (in_array($d['category'], ['TWK', 'TIU'], true)) {
                if (! preg_match('/^[A-E]$/', $d['answer'])) {
                    $errors[] = 'Kunci harus A–E untuk TWK/TIU.';
                }
                if (array_filter($d['scores']) !== []) {
                    $warnings[] = 'TWK/TIU tidak memakai bobot; kolom bobot diabaikan.';
                }
            }

            $code = mb_strtoupper($d['externalCode']);
            if ($code !== '') {
                if (! preg_match('/^[A-Za-z0-9_-]{1,40}$/', $d['externalCode'])) {
                    $errors[] = 'kode_soal hanya boleh huruf, angka, - dan _ (maks 40).';
                }
                if (($seen[$code] ?? 0) > 1) {
                    $errors[] = "kode_soal \"{$d['externalCode']}\" muncul lebih dari sekali di file ini.";
                }
                if ($mode === 'add' && $codes->has($code)) {
                    $errors[] = "kode_soal \"{$d['externalCode']}\" sudah ada. Pilih mode \"Tambah & perbarui\" untuk memperbaruinya.";
                }
            }
            if ($d['imageUrl'] !== '' && ! preg_match('#^https://\S+$#i', $d['imageUrl'])) {
                $errors[] = 'gambar_soal harus URL https://.';
            }
            $updating = $mode === 'upsert' && $code !== '' && $codes->has($code);
            if ($d['text'] !== '' && ! $updating && $texts->has($this->normalizeText($d['text']))) {
                $warnings[] = 'Teks soal sangat mirip soal yang sudah ada (kemungkinan duplikat).';
            }

            return [
                'row' => $row['row'],
                'status' => $errors ? 'error' : ($warnings ? 'peringatan' : 'valid'),
                'messages' => [...$errors, ...$warnings],
                'data' => $d,
            ];
        }, $rows);
    }

    /**
     * Simpan pratinjau sebagai batch (baris disimpan 24 jam untuk commit & unduhan baris gagal).
     *
     * @param  list<array{row: int, status: string, messages: list<string>, data: array<string, mixed>}>  $validated
     */
    public function storePreview(User $admin, string $fileName, array $validated): ImportBatch
    {
        return DB::transaction(function () use ($admin, $fileName, $validated) {
            // Pratinjau lama milik admin ini yang tidak di-commit dibuang.
            $stale = ImportBatch::query()->where('admin_id', $admin->id)->where('status', 'preview')->pluck('id');
            ImportRow::query()->whereIn('batch_id', $stale)->delete();
            ImportBatch::query()->whereIn('id', $stale)->delete();

            $batch = ImportBatch::query()->create([
                'id' => 'imp-'.Str::lower((string) Str::ulid()),
                'admin_id' => $admin->id,
                'file_name' => $fileName,
                'total_rows' => count($validated),
                'status' => 'preview',
            ]);
            $this->storeRows($batch, $validated);

            return $batch;
        });
    }

    /**
     * Validasi ulang dengan opsi final & isi database terbaru, lalu simpan baris valid/peringatan (semua atau tidak sama sekali).
     */
    public function commit(ImportBatch $batch, string $mode, bool $autoCreateSubcategory): ImportBatch
    {
        return DB::transaction(function () use ($batch, $mode, $autoCreateSubcategory) {
            $rows = $batch->rows()->get()->map(fn (ImportRow $r) => ['row' => $r->row_number, 'data' => $r->payload])->all();
            $validated = $this->validate($rows, $mode, $autoCreateSubcategory);
            $created = [];
            $updated = [];

            foreach ($validated as $i => $row) {
                if ($row['status'] === 'error') {
                    continue;
                }
                $d = $row['data'];
                $subcategory = $this->subcategoryFor($d['category'], $d['subcategory']);
                $isTkp = $d['category'] === 'TKP';
                $attributes = [
                    'category' => $d['category'],
                    'subcategory_id' => $subcategory->id,
                    'subcategory' => $subcategory->name,
                    'type' => $d['type'],
                    'level' => self::LEVELS[mb_strtolower($d['level'])],
                    'text' => $d['text'],
                    'options' => array_map(fn (int $i) => array_filter([
                        'key' => mb_strtoupper(self::KEYS[$i]),
                        'text' => $d['options'][$i],
                        'score' => $isTkp ? (int) $d['scores'][$i] : null,
                    ], fn ($v) => $v !== null), range(0, 4)),
                    'answer' => $isTkp ? null : $d['answer'],
                    'explanation' => $d['explanation'],
                    'reference' => $d['reference'],
                    'is_premium' => $d['access'] === 'premium',
                    'is_active' => true,
                    // Hasil impor tidak langsung tayang.
                    'is_reviewed' => false,
                    'external_code' => $d['externalCode'] !== '' ? $d['externalCode'] : null,
                    'image_url' => $d['imageUrl'] !== '' ? $d['imageUrl'] : null,
                    'tags' => $d['tags'],
                    'option_explanations' => $this->optionExplanations($d['optionExplanations']),
                    'import_batch_id' => $batch->id,
                ];

                $existing = $d['externalCode'] !== '' ? Question::query()->whereRaw('UPPER(external_code) = ?', [mb_strtoupper($d['externalCode'])])->first() : null;
                if ($existing) {
                    if ($existing->type->value !== $attributes['type'] && $this->usedByOtherKind($existing, $attributes['type'])) {
                        $validated[$i]['status'] = 'error';
                        array_unshift($validated[$i]['messages'], 'Jenis soal tidak bisa diubah: soal masih dipakai paket berjenis lain.');

                        continue;
                    }
                    // ID internal tetap; kunci/bobot berubah → label "Kunci diperbarui" di pembahasan lama.
                    $existing->update([...$attributes, 'key_updated_at' => $existing->keyChangedBy($attributes) ? now() : $existing->key_updated_at]);
                    $updated[] = $existing->id;
                } else {
                    $question = Question::query()->create([...$attributes, 'id' => Str::lower($d['category']).'-'.Str::lower(Str::random(8))]);
                    $created[] = $question->id;
                }
            }

            ImportRow::query()->where('batch_id', $batch->id)->delete();
            $this->storeRows($batch, $validated);
            $batch->update([
                'mode' => $mode,
                'status' => 'done',
                'added' => count($created),
                'updated' => count($updated),
                'skipped' => count($validated) - count($created) - count($updated),
                'created_ids' => $created,
                'updated_ids' => $updated,
            ]);

            return $batch->fresh('admin');
        });
    }

    /**
     * Hapus soal baru dari batch yang belum dipakai attempt; yang sudah dipakai dinonaktifkan.
     * Soal yang hanya diperbarui oleh batch tidak dikembalikan.
     *
     * @return array{deleted: int, deactivated: int, untouchedUpdated: int}
     */
    public function rollback(ImportBatch $batch): array
    {
        return DB::transaction(function () use ($batch) {
            $deleted = 0;
            $deactivated = 0;
            foreach (Question::query()->whereIn('id', $batch->created_ids ?? [])->get() as $question) {
                $needle = '%"'.$question->id.'"%';
                if (DB::table('attempts')->whereRaw('CAST(question_ids AS TEXT) LIKE ?', [$needle])->exists()) {
                    $question->update(['is_active' => false]);
                    $deactivated++;
                } else {
                    Package::query()->whereRaw('CAST(question_ids AS TEXT) LIKE ?', [$needle])->get()
                        ->each(fn (Package $p) => $p->update(['question_ids' => array_values(array_diff($p->question_ids, [$question->id]))]));
                    $question->delete();
                    $deleted++;
                }
            }
            $batch->update(['status' => 'rolled_back']);

            return ['deleted' => $deleted, 'deactivated' => $deactivated, 'untouchedUpdated' => count($batch->updated_ids ?? [])];
        });
    }

    public function errorsCsv(ImportBatch $batch): string
    {
        $rows = $batch->rows()->where('status', 'error')->get()->map(function (ImportRow $r) {
            $d = $r->payload;

            return [
                $d['externalCode'], $d['category'], $d['subcategory'], $d['type'], $d['level'], $d['access'], $d['text'], ...$d['options'], $d['answer'], ...$d['scores'],
                $d['explanation'], ...$d['optionExplanations'], $d['reference'], $d['imageUrl'], implode('|', $d['tags']), implode(' | ', $r->messages),
            ];
        })->all();

        return "\u{FEFF}".$this->toCsv([[...self::COLUMNS, 'error'], ...$rows]);
    }

    /**
     * @param  list<array{row: int, status: string, messages: list<string>, data: array<string, mixed>}>  $validated
     */
    private function storeRows(ImportBatch $batch, array $validated): void
    {
        foreach (array_chunk($validated, 200) as $chunk) {
            ImportRow::query()->insert(array_map(fn (array $r) => [
                'batch_id' => $batch->id,
                'row_number' => $r['row'],
                'payload' => json_encode($r['data'], JSON_UNESCAPED_UNICODE),
                'status' => $r['status'],
                'messages' => json_encode($r['messages'], JSON_UNESCAPED_UNICODE),
                'created_at' => now(),
            ], $chunk));
        }
    }

    private function subcategoryFor(string $category, string $name): QuestionSubcategory
    {
        $existing = QuestionSubcategory::query()->where('category', $category)->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])->first();

        return $existing ?? QuestionSubcategory::query()->create([
            'id' => 'sub-'.Str::lower(Str::random(10)),
            'category' => $category,
            'name' => $name,
            'sort_order' => (int) QuestionSubcategory::query()->max('sort_order') + 1,
        ]);
    }

    private function usedByOtherKind(Question $question, string $type): bool
    {
        return Package::query()->where('kind', '!=', $type)->whereRaw('CAST(question_ids AS TEXT) LIKE ?', ['%"'.$question->id.'"%'])->exists();
    }

    /**
     * @param  list<string>  $values
     * @return array<string, string>|null
     */
    private function optionExplanations(array $values): ?array
    {
        $out = [];
        foreach ($values as $i => $value) {
            if ($value !== '') {
                $out[mb_strtoupper(self::KEYS[$i])] = $value;
            }
        }

        return $out ?: null;
    }

    public function detectDelimiter(string $text): string
    {
        $comma = 0;
        $semi = 0;
        $quoted = false;
        $length = strlen($text);
        for ($i = 0; $i < $length; $i++) {
            $ch = $text[$i];
            if ($ch === '"') {
                $quoted = ! $quoted;
            } elseif (! $quoted && ($ch === "\n" || $ch === "\r")) {
                break;
            } elseif (! $quoted && $ch === ',') {
                $comma++;
            } elseif (! $quoted && $ch === ';') {
                $semi++;
            }
        }

        return $semi > $comma ? ';' : ',';
    }

    /**
     * Parser CSV RFC 4180: sel berkutip boleh berisi pemisah, baris baru, dan "" sebagai tanda kutip.
     *
     * @return list<list<string>>
     */
    public function parse(string $text, string $delimiter): array
    {
        $rows = [];
        $row = [];
        $cell = '';
        $quoted = false;
        $length = strlen($text);
        for ($i = 0; $i < $length; $i++) {
            $ch = $text[$i];
            if ($quoted) {
                if ($ch === '"') {
                    if (($text[$i + 1] ?? '') === '"') {
                        $cell .= '"';
                        $i++;
                    } else {
                        $quoted = false;
                    }
                } else {
                    $cell .= $ch;
                }
            } elseif ($ch === '"' && $cell === '') {
                $quoted = true;
            } elseif ($ch === $delimiter) {
                $row[] = $cell;
                $cell = '';
            } elseif ($ch === "\n" || $ch === "\r") {
                if ($ch === "\r" && ($text[$i + 1] ?? '') === "\n") {
                    $i++;
                }
                $row[] = $cell;
                $rows[] = $row;
                $row = [];
                $cell = '';
            } else {
                $cell .= $ch;
            }
        }
        if ($cell !== '' || $row !== []) {
            $row[] = $cell;
            $rows[] = $row;
        }

        return array_values(array_filter($rows, fn (array $r) => collect($r)->contains(fn (string $c) => trim($c) !== '')));
    }

    private function normalizeHeader(string $header): string
    {
        $key = preg_replace('/[\s-]+/', '_', mb_strtolower(trim(preg_replace('/^\x{FEFF}/u', '', $header) ?? $header))) ?? '';

        return self::ALIASES[$key] ?? $key;
    }

    /**
     * Trim + buang karakter kontrol (kecuali baris baru & tab). Disimpan sebagai teks polos.
     */
    private function clean(string $value): string
    {
        return trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '');
    }

    private function normalizeText(string $text): string
    {
        return preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower($text)) ?? '';
    }

    /**
     * @param  list<list<string|null>>  $rows
     */
    private function toCsv(array $rows): string
    {
        return implode("\r\n", array_map(fn (array $r) => implode(',', array_map(
            fn ($v) => preg_match('/[",;\n\r]/', (string) $v) ? '"'.str_replace('"', '""', (string) $v).'"' : (string) $v,
            $r,
        )), $rows))."\r\n";
    }
}
