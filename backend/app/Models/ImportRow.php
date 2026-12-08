<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Hasil pratinjau impor per baris (dihapus setelah 24 jam).
 *
 * @property array<string, mixed> $payload
 * @property list<string> $messages
 */
#[Fillable(['batch_id', 'row_number', 'payload', 'status', 'messages', 'created_at'])]
class ImportRow extends Model
{
    public const UPDATED_AT = null;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['payload' => 'array', 'messages' => 'array', 'row_number' => 'integer'];
    }
}
