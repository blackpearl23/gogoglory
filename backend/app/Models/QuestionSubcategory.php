<?php

namespace App\Models;

use App\Enums\QuestionCategory;
use App\Models\Concerns\HasStringId;
use Database\Factories\QuestionSubcategoryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Subkategori bank soal (mis. "Deret Angka"). Daftar baku ditanam migration; admin dapat menambah.
 *
 * @property string $id
 * @property QuestionCategory $category
 * @property string $name
 */
#[Fillable(['id', 'category', 'name', 'sort_order'])]
class QuestionSubcategory extends Model
{
    /** @use HasFactory<QuestionSubcategoryFactory> */
    use HasFactory, HasStringId;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => QuestionCategory::class,
            'sort_order' => 'integer',
        ];
    }

    /**
     * @return HasMany<Question, $this>
     */
    public function questions(): HasMany
    {
        return $this->hasMany(Question::class, 'subcategory_id');
    }

    /**
     * @param  Builder<QuestionSubcategory>  $query
     */
    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('category')->orderBy('sort_order')->orderBy('created_at')->orderBy('name');
    }

    /**
     * @return array{id: string, category: string, name: string}
     */
    public function toContract(): array
    {
        return ['id' => $this->id, 'category' => $this->category->value, 'name' => $this->name];
    }
}
