<?php

namespace Database\Factories;

use App\Enums\QuestionCategory;
use App\Models\QuestionSubcategory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<QuestionSubcategory>
 */
class QuestionSubcategoryFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'category' => fake()->randomElement(QuestionCategory::values()),
            'name' => fake()->unique()->words(2, true),
            'sort_order' => 100,
        ];
    }
}
