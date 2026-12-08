<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Aturan bisnis GoGoGlory
    |--------------------------------------------------------------------------
    */

    'premium' => [
        'price' => (int) env('GGG_PREMIUM_PRICE', 10000),
        'days' => (int) env('GGG_PREMIUM_DAYS', 365),
        /** Premium aktif boleh diperpanjang bila sisa masa aktif ≤ N hari. */
        'renewal_window_days' => (int) env('GGG_PREMIUM_RENEWAL_WINDOW_DAYS', 30),
    ],

    /** Maksimal perangkat aktif per akun. Login ke perangkat berikutnya ditolak. */
    'max_devices' => (int) env('GGG_MAX_DEVICES', 3),

    /** Attempt yang dijeda lebih lama dari ini diakhiri otomatis dan dinilai apa adanya. */
    'pause_session_hours' => (int) env('GGG_PAUSE_SESSION_HOURS', 24),

    /** Akun free mendapat pembahasan untuk N soal berbeda per hari (soal yang pernah dibuka tetap terbuka). */
    'free_explanations' => (int) env('GGG_FREE_EXPLANATIONS', 5),

    /** Zona waktu bisnis: batas hari untuk streak, target harian, progres mingguan, dan kuota harian. */
    'timezone' => env('GGG_TIMEZONE', 'Asia/Jakarta'),

    /** Persentil baru ditampilkan bila sudah ada cukup pembanding. */
    'percentile_min_samples' => (int) env('GGG_PERCENTILE_MIN_SAMPLES', 20),

    /** Masa tenggang sebelum akun yang meminta penghapusan dianonimkan. */
    'deletion_grace_days' => (int) env('GGG_DELETION_GRACE_DAYS', 7),

    /** Batas laporan soal per peserta per hari (WIB). */
    'reports_per_day' => (int) env('GGG_REPORTS_PER_DAY', 20),

    'max_bookmarks' => 500,

    'support' => [
        /** Nilai awal; setelah itu diubah admin lewat app_settings. */
        'whatsapp' => env('SUPPORT_WHATSAPP', '6281288312512'),
        'hours' => env('SUPPORT_HOURS', 'Setiap hari 08.00–21.00 WIB'),
    ],

    'import' => [
        'max_kb' => 2048,
        'max_rows' => 1000,
    ],

    'payment' => [
        /** Driver gateway QRIS. Saat ini hanya "mock"; tambahkan driver baru di PaymentServiceProvider. */
        'driver' => env('GGG_PAYMENT_DRIVER', 'mock'),
        'expiry_minutes' => (int) env('GGG_PAYMENT_EXPIRY_MINUTES', 15),
        'webhook_secret' => env('GGG_PAYMENT_WEBHOOK_SECRET'),
        /** Endpoint simulasi callback hanya aktif untuk driver mock di luar produksi. */
        'allow_simulation' => (bool) env('GGG_PAYMENT_ALLOW_SIMULATION', env('APP_ENV') !== 'production'),
    ],

];
