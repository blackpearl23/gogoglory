<?php

namespace App\Models\Concerns;

use Illuminate\Support\Str;

/**
 * Primary key string bebas (mis. "pk-twk-dasar" dari seeder); ULID otomatis bila kosong.
 */
trait HasStringId
{
    public static function bootHasStringId(): void
    {
        static::creating(function (self $model): void {
            $model->{$model->getKeyName()} ??= Str::lower((string) Str::ulid());
        });
    }

    public function getIncrementing(): bool
    {
        return false;
    }

    public function getKeyType(): string
    {
        return 'string';
    }
}
