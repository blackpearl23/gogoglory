<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Paket akses Premium yang diatur admin. Paket "free" hanya untuk tampilan perbandingan (harga 0).
 *
 * @property list<string> $features
 */
#[Fillable(['id', 'name', 'price', 'duration_days', 'description', 'tagline', 'features', 'badge', 'highlight', 'sort_order', 'active'])]
class PremiumPlan extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'duration_days' => 'integer',
            'features' => 'array',
            'highlight' => 'boolean',
            'sort_order' => 'integer',
            'active' => 'boolean',
        ];
    }

    public function isPaid(): bool
    {
        return $this->price > 0;
    }

    /**
     * @param  Builder<PremiumPlan>  $query
     */
    public function scopePurchasable(Builder $query): void
    {
        $query->where('active', true)->where('price', '>', 0);
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'price' => $this->price,
            'durationDays' => $this->duration_days,
            'description' => $this->description,
            'tagline' => $this->tagline,
            'features' => $this->features ?? [],
            'badge' => $this->badge,
            'highlight' => $this->highlight,
            'sortOrder' => $this->sort_order,
            'active' => $this->active,
        ];
    }
}
