<?php

namespace App\Http\Requests\Admin;

use App\Enums\QuestionCategory;
use App\Enums\QuestionType;
use App\Models\QuestionSubcategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class QuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->isAdmin();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'category' => ['required', Rule::enum(QuestionCategory::class)],
            'subcategoryId' => [
                'required', 'string',
                Rule::exists('question_subcategories', 'id')->where('category', $this->input('category')),
            ],
            'type' => ['required', Rule::enum(QuestionType::class)],
            'level' => ['required', Rule::in(['Mudah', 'Sedang', 'Sulit'])],
            'text' => ['required', 'string', 'max:5000'],
            'options' => ['required', 'array', 'min:2', 'max:5'],
            'options.*.key' => ['required', 'string', 'max:4', 'distinct'],
            'options.*.text' => ['required', 'string', 'max:1000'],
            'options.*.score' => ['nullable', 'integer'],
            'answer' => ['nullable', 'string', 'max:4'],
            'explanation' => ['required', 'string', 'max:5000'],
            'reference' => ['nullable', 'string', 'max:255'],
            'premium' => ['boolean'],
            'active' => ['boolean'],
            'reviewed' => ['boolean'],
            'externalCode' => ['nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', Rule::unique('questions', 'external_code')->ignore($this->route('question'))],
            'imageUrl' => ['nullable', 'string', 'max:1000', 'regex:#^https://\S+$#i'],
            'tags' => ['nullable', 'array', 'max:20'],
            'tags.*' => ['string', 'max:40'],
            'optionExplanations' => ['nullable', 'array'],
            'optionExplanations.*' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'text.required' => 'Teks soal wajib diisi.',
            'subcategoryId.required' => 'Pilih subkategori.',
            'subcategoryId.exists' => 'Pilih subkategori yang sesuai kategori.',
            'type.required' => 'Pilih jenis soal.',
            'explanation.required' => 'Pembahasan wajib diisi.',
            'options.*.text.required' => 'Semua opsi jawaban wajib diisi.',
            'options.min' => 'Minimal 2 opsi jawaban.',
            'externalCode.unique' => 'Kode soal sudah dipakai soal lain.',
            'externalCode.regex' => 'Kode soal hanya boleh huruf, angka, - dan _ (maks 40).',
            'imageUrl.regex' => 'URL gambar harus diawali https://.',
        ];
    }

    /**
     * @return array<int, \Closure(Validator): void>
     */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $options = collect($this->input('options'));

            if ($this->input('category') === QuestionCategory::Tkp->value) {
                if ($options->contains(fn (array $option) => ! isset($option['score']) || $option['score'] < 1 || $option['score'] > 5)) {
                    $validator->errors()->add('options', 'Setiap opsi TKP wajib memiliki bobot 1–5.');
                }
            } elseif (! $options->pluck('key')->contains($this->input('answer'))) {
                $validator->errors()->add('answer', 'Pilih kunci jawaban.');
            }
        }];
    }

    /**
     * Atribut model dari input tervalidasi.
     *
     * @return array<string, mixed>
     */
    public function toModelAttributes(): array
    {
        $data = $this->validated();
        $isTkp = $data['category'] === QuestionCategory::Tkp->value;

        return [
            'category' => $data['category'],
            'subcategory_id' => $data['subcategoryId'],
            // Nama disalin agar riwayat, hasil, dan pembahasan tetap menampilkan subkategori tanpa join.
            'subcategory' => QuestionSubcategory::query()->whereKey($data['subcategoryId'])->value('name'),
            'type' => $data['type'],
            'level' => $data['level'],
            'text' => $data['text'],
            'options' => collect($data['options'])->map(fn (array $option) => array_filter([
                'key' => $option['key'],
                'text' => $option['text'],
                'score' => $isTkp ? (int) $option['score'] : null,
            ], fn (mixed $value) => $value !== null))->values()->all(),
            'answer' => $isTkp ? null : $data['answer'],
            'explanation' => $data['explanation'],
            'reference' => $data['reference'] ?? '',
            'is_premium' => (bool) ($data['premium'] ?? false),
            'is_active' => (bool) ($data['active'] ?? true),
            'is_reviewed' => (bool) ($data['reviewed'] ?? false),
            'external_code' => ($data['externalCode'] ?? '') !== '' ? $data['externalCode'] : null,
            'image_url' => ($data['imageUrl'] ?? '') !== '' ? $data['imageUrl'] : null,
            'tags' => array_values(array_filter(array_map('trim', $data['tags'] ?? []))),
            'option_explanations' => collect($data['optionExplanations'] ?? [])->map(fn ($v) => trim((string) $v))->filter()->all() ?: null,
        ];
    }
}
