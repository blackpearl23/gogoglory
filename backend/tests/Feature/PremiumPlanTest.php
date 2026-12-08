<?php

namespace Tests\Feature;

use App\Models\PaymentTransaction;
use App\Models\PremiumPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Paket Premium (Free, Kilat 1 Bulan, Fokus 3 Bulan, Juara 1 Tahun) yang diatur admin.
 */
class PremiumPlanTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function payload(string $id, array $overrides = []): array
    {
        return [...PremiumPlan::query()->findOrFail($id)->toContract(), ...$overrides];
    }

    public function test_public_plan_list_shows_active_plans_in_order(): void
    {
        $response = $this->getJson('/api/v1/plans')->assertOk();

        $this->assertSame(['free', 'kilat', 'fokus', 'juara'], array_column($response->json(), 'id'));
        $response->assertJsonPath('1.price', 9900)->assertJsonPath('1.durationDays', 30)
            ->assertJsonPath('2.price', 19900)->assertJsonPath('2.durationDays', 90)->assertJsonPath('2.highlight', true)
            ->assertJsonPath('3.price', 49900)->assertJsonPath('3.durationDays', 365);
    }

    public function test_buying_a_plan_grants_its_duration_and_snapshots_the_plan(): void
    {
        $this->freezeSecond();
        $user = User::factory()->create();
        $this->actingFromDevice($user);

        $payment = $this->postJson('/api/v1/payments', ['planId' => 'fokus'])->assertCreated()
            ->assertJsonPath('amount', 19900)->assertJsonPath('planName', 'Fokus 3 Bulan')->assertJsonPath('durationDays', 90);

        // Admin menaikkan harga setelah tagihan dibuat: tagihan lama tidak berubah.
        PremiumPlan::query()->whereKey('fokus')->update(['price' => 29900, 'duration_days' => 120]);
        $this->postJson("/api/v1/payments/{$payment->json('id')}/simulate-callback", ['result' => 'success'])->assertOk()->assertJsonPath('amount', 19900);

        $this->assertTrue($user->fresh()->premium_until->equalTo(now()->addDays(90)));
    }

    public function test_choosing_another_plan_cancels_the_pending_bill(): void
    {
        $this->actingFromDevice(User::factory()->create());
        $first = $this->postJson('/api/v1/payments', ['planId' => 'kilat'])->json('id');

        $second = $this->postJson('/api/v1/payments', ['planId' => 'juara'])->assertCreated()->json('id');

        $this->assertNotSame($first, $second);
        $this->assertSame('Dibatalkan', PaymentTransaction::query()->find($first)->status->value);
    }

    public function test_free_inactive_or_unknown_plans_cannot_be_bought(): void
    {
        $this->actingFromDevice(User::factory()->create());
        PremiumPlan::query()->whereKey('kilat')->update(['active' => false]);

        $this->postJson('/api/v1/payments', ['planId' => 'free'])->assertUnprocessable();
        $this->postJson('/api/v1/payments', ['planId' => 'kilat'])->assertUnprocessable();
        $this->postJson('/api/v1/payments', ['planId' => 'tidak-ada'])->assertUnprocessable();
        $this->postJson('/api/v1/payments')->assertUnprocessable();
    }

    public function test_admin_can_change_price_duration_description_and_tagline(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->putJson('/api/v1/admin/plans/fokus', $this->payload('fokus', [
            'price' => 24900, 'durationDays' => 100, 'description' => 'Deskripsi baru', 'tagline' => 'Promo awal tahun!', 'features' => ['A', '', 'B'],
        ]))->assertOk()->assertJsonPath('price', 24900)->assertJsonPath('features', ['A', 'B']);

        $this->getJson('/api/v1/plans')->assertJsonPath('2.tagline', 'Promo awal tahun!')->assertJsonPath('2.durationDays', 100);
    }

    public function test_plan_validation_rules(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());

        $this->putJson('/api/v1/admin/plans/kilat', $this->payload('kilat', ['price' => 500]))->assertUnprocessable();
        $this->putJson('/api/v1/admin/plans/kilat', $this->payload('kilat', ['durationDays' => 0]))->assertUnprocessable();
        $this->putJson('/api/v1/admin/plans/kilat', $this->payload('kilat', ['tagline' => '']))->assertUnprocessable();
        $this->putJson('/api/v1/admin/plans/free', $this->payload('free', ['price' => 5000]))->assertUnprocessable()
            ->assertJsonPath('message', 'Paket Free harus tetap gratis tanpa masa aktif.');
    }

    public function test_the_last_purchasable_plan_cannot_be_deactivated(): void
    {
        $this->actingFromDevice(User::factory()->admin()->create());
        PremiumPlan::query()->whereIn('id', ['kilat', 'fokus'])->update(['active' => false]);

        $this->putJson('/api/v1/admin/plans/juara', $this->payload('juara', ['active' => false]))->assertUnprocessable()
            ->assertJsonPath('message', 'Minimal satu paket berbayar harus aktif.');
        $this->getJson('/api/v1/admin/plans')->assertOk()->assertJsonCount(4);
    }

    public function test_non_admin_cannot_change_plans(): void
    {
        $this->actingFromDevice(User::factory()->create());

        $this->putJson('/api/v1/admin/plans/fokus', $this->payload('fokus', ['price' => 1000]))->assertForbidden();
    }
}
