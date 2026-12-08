<?php

namespace Database\Factories;

use App\Enums\UserRole;
use App\Models\LegalDocument;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    /**
     * The current password being used by the factory.
     */
    protected static ?string $password;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            // Sudah menyetujui versi dokumen legal yang berlaku.
            'terms_version' => fn () => max(1, LegalDocument::currentVersion('terms')),
            'privacy_version' => fn () => max(1, LegalDocument::currentVersion('privacy')),
            'consented_at' => now(),
        ];
    }

    public function admin(): static
    {
        return $this->state(fn (array $attributes) => ['role' => UserRole::Admin]);
    }

    public function premium(int $days = 365): static
    {
        return $this->state(fn (array $attributes) => ['premium_until' => now()->addDays($days)]);
    }

    /**
     * Akun yang dibuat lewat Google (tanpa password).
     */
    public function google(string $sub = 'google-sub-1'): static
    {
        return $this->state(fn (array $attributes) => ['google_sub' => $sub, 'password' => null]);
    }

    public function suspended(): static
    {
        return $this->state(fn (array $attributes) => ['suspended_at' => now()]);
    }

    /**
     * Indicate that the model's email address should be unverified.
     */
    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }
}
