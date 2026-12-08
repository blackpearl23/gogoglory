<?php

namespace App\Models;

use App\Models\Concerns\HasStringId;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['id', 'category', 'question', 'answer_md', 'sort_order', 'active'])]
class Faq extends Model
{
    use HasStringId;

    public const CATEGORIES = ['Akun', 'Pembayaran', 'Latihan & Tryout', 'Skor', 'Lainnya'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['active' => 'boolean', 'sort_order' => 'integer'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toContract(): array
    {
        return ['id' => $this->id, 'category' => $this->category, 'question' => $this->question, 'answer' => $this->answer_md, 'sortOrder' => $this->sort_order, 'active' => $this->active];
    }
}
