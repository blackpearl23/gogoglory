<?php

namespace App\Http\Resources\Admin;

use App\Models\Question;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Question
 */
class QuestionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category' => $this->category->value,
            'subcategoryId' => $this->subcategory_id,
            'subcategory' => $this->subcategory,
            'type' => $this->type->value,
            'level' => $this->level,
            'text' => $this->text,
            'options' => $this->options,
            'answer' => $this->answer,
            'explanation' => $this->explanation,
            'reference' => $this->reference,
            'premium' => $this->is_premium,
            'active' => $this->is_active,
            'reviewed' => $this->is_reviewed,
            'externalCode' => $this->external_code,
            'optionExplanations' => $this->option_explanations,
            'imageUrl' => $this->image_url,
            'tags' => $this->tags ?? [],
            'importBatchId' => $this->import_batch_id,
            'keyUpdatedAt' => $this->key_updated_at?->toIso8601ZuluString(),
        ];
    }
}
