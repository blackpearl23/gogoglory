<?php

namespace App\Models;

use App\Models\Concerns\HasStringId;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['id', 'slug', 'title', 'category', 'subcategory', 'theme', 'level', 'is_premium', 'source', 'read_minutes', 'content'])]
class Material extends Model
{
    use HasStringId;

    public const CATEGORIES = ['TWK', 'TIU', 'TKP', 'SKB', 'Strategi'];

    /** Kategori dengan subkategori tetap (id) — dipakai untuk pengelompokan di menu peserta. */
    public const STRUCTURED_CATEGORIES = ['TWK', 'TIU', 'TKP'];

    public const TRACKS = ['materi', 'quick_win'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_premium' => 'boolean',
            'read_minutes' => 'integer',
        ];
    }

    public function isLockedFor(User $user): bool
    {
        return $this->is_premium && ! $user->isPremium();
    }

    /**
     * Pratinjau untuk akun yang belum berhak: dua blok pertama.
     */
    public function preview(): string
    {
        return implode("\n\n", array_slice(preg_split('/\n\s*\n/', trim($this->content)) ?: [], 0, 2));
    }
}
