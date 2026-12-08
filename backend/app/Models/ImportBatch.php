<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property list<string>|null $created_ids
 * @property list<string>|null $updated_ids
 */
#[Fillable(['id', 'admin_id', 'file_name', 'mode', 'total_rows', 'added', 'updated', 'skipped', 'status', 'created_ids', 'updated_ids'])]
class ImportBatch extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['created_ids' => 'array', 'updated_ids' => 'array'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function admin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'admin_id');
    }

    /**
     * @return HasMany<ImportRow, $this>
     */
    public function rows(): HasMany
    {
        return $this->hasMany(ImportRow::class, 'batch_id')->orderBy('row_number');
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return [
            'id' => $this->id,
            'fileName' => $this->file_name,
            'adminName' => $this->admin?->name ?? '-',
            'mode' => $this->mode,
            'totalRows' => $this->total_rows,
            'added' => $this->added,
            'updated' => $this->updated,
            'skipped' => $this->skipped,
            'status' => $this->status,
            'createdAt' => $this->created_at->toIso8601ZuluString(),
        ];
    }
}
