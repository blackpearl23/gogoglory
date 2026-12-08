<?php

namespace App\Models;

use App\Enums\QuestionCategory;
use App\Enums\QuestionType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property string $id
 * @property QuestionCategory $category
 * @property QuestionType $type
 * @property list<array{key: string, text: string, score?: int}> $options
 */
#[Fillable(['id', 'category', 'subcategory', 'subcategory_id', 'type', 'level', 'text', 'options', 'answer', 'explanation', 'reference', 'is_premium', 'is_active', 'is_reviewed', 'external_code', 'option_explanations', 'image_url', 'tags', 'import_batch_id', 'key_updated_at'])]
class Question extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => QuestionCategory::class,
            'type' => QuestionType::class,
            'options' => 'array',
            'is_premium' => 'boolean',
            'is_active' => 'boolean',
            'is_reviewed' => 'boolean',
            'option_explanations' => 'array',
            'tags' => 'array',
            'key_updated_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<QuestionSubcategory, $this>
     */
    public function subcategoryRef(): BelongsTo
    {
        return $this->belongsTo(QuestionSubcategory::class, 'subcategory_id');
    }

    /**
     * @param  Builder<Question>  $query
     */
    public function scopeOfType(Builder $query, QuestionType $type): void
    {
        $query->where('type', $type);
    }

    /**
     * Soal tayang ke peserta hanya bila aktif dan sudah direview.
     *
     * @param  Builder<Question>  $query
     */
    public function scopeLive(Builder $query): void
    {
        $query->where('is_active', true)->where('is_reviewed', true);
    }

    /**
     * @param  Builder<Question>  $query
     */
    public function scopeAccessibleTo(Builder $query, User $user): void
    {
        if (! $user->isPremium()) {
            $query->where('is_premium', false);
        }
    }

    /**
     * Kunci (TWK/TIU) atau bobot TKP berbeda dari atribut baru → label "Kunci diperbarui" di pembahasan lama.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function keyChangedBy(array $attributes): bool
    {
        $scores = fn (array $options) => array_map(fn (array $option) => (int) ($option['score'] ?? 0), $options);

        return ($attributes['answer'] ?? null) !== $this->answer
            || $scores($attributes['options'] ?? []) !== $scores($this->options ?? []);
    }

    public function isLive(): bool
    {
        return $this->is_active && $this->is_reviewed;
    }

    /**
     * Kunci jawaban: untuk TKP adalah opsi berbobot tertinggi.
     */
    public function bestKey(): string
    {
        if ($this->category !== QuestionCategory::Tkp) {
            return (string) $this->answer;
        }

        return collect($this->options)->sortByDesc('score')->first()['key'];
    }

    /**
     * @return array<string, int>|null
     */
    public function scoreMap(): ?array
    {
        if ($this->category !== QuestionCategory::Tkp) {
            return null;
        }

        return collect($this->options)->mapWithKeys(fn (array $option) => [$option['key'] => (int) ($option['score'] ?? 0)])->all();
    }
}
