<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Pembahasan soal yang sudah dibuka akun free (sekali terbuka, tetap terbuka).
 */
#[Fillable(['user_id', 'question_id', 'unlocked_on'])]
class ExplanationUnlock extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['unlocked_on' => 'date'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
