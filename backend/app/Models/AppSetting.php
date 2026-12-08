<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Pengaturan yang bisa diubah admin tanpa deploy (mis. nomor WhatsApp bantuan).
 */
#[Fillable(['key', 'value', 'updated_by', 'updated_at'])]
class AppSetting extends Model
{
    public const CREATED_AT = null;

    public $incrementing = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    public static function get(string $key, string $default = ''): string
    {
        return (string) (self::query()->find($key)?->value ?? $default);
    }

    public static function put(string $key, string $value, ?int $by = null): void
    {
        self::query()->updateOrCreate(['key' => $key], ['value' => $value, 'updated_by' => $by]);
    }
}
