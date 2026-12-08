<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

/**
 * Gambar soal yang diunggah admin (menu Media).
 */
#[Fillable(['id', 'path', 'file_name', 'size', 'uploaded_by'])]
class MediaFile extends Model
{
    protected $table = 'media';

    public $incrementing = false;

    protected $keyType = 'string';

    public function url(): string
    {
        return Storage::disk('public')->url($this->path);
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return ['id' => $this->id, 'url' => $this->url(), 'fileName' => $this->file_name, 'size' => $this->size, 'createdAt' => $this->created_at->toIso8601ZuluString()];
    }
}
