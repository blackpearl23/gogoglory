<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Kebijakan Privasi & Syarat Ketentuan berversi (PRD F5). Versi aktif = versi terbesar per jenis.
 *
 * @property Carbon $effective_at
 */
#[Fillable(['type', 'version', 'content_md', 'change_summary', 'effective_at'])]
class LegalDocument extends Model
{
    public const TYPES = ['privacy', 'terms'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['effective_at' => 'datetime', 'version' => 'integer'];
    }

    public static function current(string $type): ?self
    {
        return self::query()->where('type', $type)->orderByDesc('version')->first();
    }

    public static function currentVersion(string $type): int
    {
        return (int) self::query()->where('type', $type)->max('version');
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return ['type' => $this->type, 'version' => $this->version, 'content' => $this->content_md, 'changeSummary' => $this->change_summary, 'effectiveAt' => $this->effective_at->toIso8601ZuluString()];
    }
}
