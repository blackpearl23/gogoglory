<?php

use Illuminate\Support\Facades\Schedule;

/*
| Aturan waktu yang otoritatif di server juga diterapkan secara lazy saat attempt diakses;
| sweep ini memastikan attempt yang ditinggalkan tetap dinilai tepat waktu.
*/
Schedule::command('gogoglory:sweep')
    ->everyMinute()
    ->withoutOverlapping(10)
    ->onOneServer();

/*
| Harian 02.00 WIB (PRD Tahap 2): statistik soal, anonimisasi akun yang lewat masa tenggang 7 hari,
| hapus pratinjau impor > 24 jam dan event analitik > 13 bulan. Backup database diatur di level server.
*/
Schedule::command('gogoglory:daily')
    ->dailyAt('02:00')
    ->timezone(config('gogoglory.timezone'))
    ->withoutOverlapping(60)
    ->onOneServer();
