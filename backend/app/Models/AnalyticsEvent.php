<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/**
 * Event analitik first-party (PRD F6), tanpa data pribadi di props.
 *
 * @property array<string, mixed>|null $props
 */
#[Fillable(['name', 'user_id', 'anon_id', 'props', 'path', 'created_at'])]
class AnalyticsEvent extends Model
{
    public const UPDATED_AT = null;

    /** Event yang boleh dikirim klien; event lain dicatat server. */
    public const CLIENT_EVENTS = ['landing_view', 'signup_started', 'paywall_view', 'help_whatsapp_clicked', 'web_vital'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['props' => 'array'];
    }

    /**
     * Catat event dari server (tidak bisa dipalsukan klien).
     *
     * @param  array<string, mixed>  $props
     */
    public static function record(string $name, ?int $userId, array $props = []): void
    {
        self::query()->create(['name' => $name, 'user_id' => $userId, 'props' => $props, 'path' => '', 'created_at' => now()]);
    }
}
