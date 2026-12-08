<?php

namespace App\Models;

use App\Models\Concerns\HasStringId;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * @property list<string> $question_ids
 */
#[Fillable(['id', 'name', 'description', 'kind', 'question_ids', 'duration_min', 'is_premium', 'is_active'])]
class Package extends Model
{
    use HasStringId;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'question_ids' => 'array',
            'duration_min' => 'integer',
            'is_premium' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @param  Builder<Package>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    public function isLockedFor(User $user): bool
    {
        return $this->is_premium && ! $user->isPremium();
    }
}
