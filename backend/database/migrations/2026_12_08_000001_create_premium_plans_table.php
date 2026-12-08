<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Paket Premium yang diatur admin (Free, Kilat 1 Bulan, Fokus 3 Bulan, Juara 1 Tahun).
 * Transaksi menyimpan salinan nama & durasi paket agar perubahan paket tidak mengubah tagihan lama.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('premium_plans', function (Blueprint $table) {
            $table->string('id', 40)->primary();
            $table->string('name', 40);
            $table->unsignedInteger('price');
            $table->unsignedSmallInteger('duration_days');
            $table->string('description', 300)->default('');
            $table->string('tagline', 140)->default('');
            $table->json('features');
            $table->string('badge', 30)->default('');
            $table->boolean('highlight')->default(false);
            $table->smallInteger('sort_order')->default(0);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        // Paket awal: database/seeders/data/plans.json (diekspor dari src/mocks/plans.ts).
        $plans = json_decode((string) file_get_contents(database_path('seeders/data/plans.json')), true);
        foreach ($plans as $plan) {
            DB::table('premium_plans')->insert([
                'id' => $plan['id'],
                'name' => $plan['name'],
                'price' => $plan['price'],
                'duration_days' => $plan['durationDays'],
                'description' => $plan['description'],
                'tagline' => $plan['tagline'],
                'features' => json_encode($plan['features'], JSON_UNESCAPED_UNICODE),
                'badge' => $plan['badge'],
                'highlight' => $plan['highlight'],
                'sort_order' => $plan['sortOrder'],
                'active' => $plan['active'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        Schema::table('payment_transactions', function (Blueprint $table) {
            $table->string('plan_id', 40)->nullable()->after('user_id');
            $table->string('plan_name', 40)->nullable()->after('plan_id');
            $table->unsignedSmallInteger('duration_days')->nullable()->after('plan_name');
        });

        // Transaksi sebelum ada paket: harga lama Rp10.000 untuk 365 hari.
        DB::table('payment_transactions')->whereNull('plan_name')->update(['plan_name' => 'Premium Tahunan (lama)', 'duration_days' => 365]);
    }

    public function down(): void
    {
        Schema::table('payment_transactions', fn (Blueprint $table) => $table->dropColumn(['plan_id', 'plan_name', 'duration_days']));
        Schema::dropIfExists('premium_plans');
    }
};
