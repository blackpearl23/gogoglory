<?php

namespace App\Http\Resources\Admin;

use App\Models\Material;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Material
 */
class MaterialResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'title' => $this->title,
            'category' => $this->category,
            'subcategory' => $this->subcategory,
            'theme' => $this->theme,
            'level' => $this->level,
            'premium' => $this->is_premium,
            'source' => $this->source,
            'readMinutes' => $this->read_minutes,
            'content' => $this->content,
        ];
    }
}
