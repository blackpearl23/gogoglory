<?php

namespace App\Http\Resources;

use App\Models\Material;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Materi untuk peserta. Konten premium yang terkunci hanya dikirim pratinjaunya.
 *
 * @mixin Material
 */
class MaterialResource extends JsonResource
{
    private bool $withContent = false;

    public function withContent(): self
    {
        $this->withContent = true;

        return $this;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $locked = $this->isLockedFor($request->user());

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title' => $this->title,
            'category' => $this->category,
            'subcategory' => $this->subcategory,
            'theme' => $this->theme,
            'level' => $this->level,
            'premium' => $this->is_premium,
            'locked' => $locked,
            'readMinutes' => $this->read_minutes,
            $this->mergeWhen($this->withContent, fn () => [
                'source' => $this->source,
                'content' => $locked ? $this->preview() : $this->content,
            ]),
        ];
    }
}
