<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\V1\Admin\QuestionImportController;
use App\Models\AnalyticsEvent;
use App\Services\Account\AccountDeletionService;
use App\Services\Exam\TimingService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('gogoglory:daily')]
#[Description('Job harian: statistik soal, anonimisasi akun lewat masa tenggang, hapus pratinjau impor > 24 jam & event analitik > 13 bulan')]
class RunDailyMaintenance extends Command
{
    public function handle(TimingService $timing, AccountDeletionService $deletion): int
    {
        $stats = $timing->computeQuestionStats();
        $purged = $deletion->purgeDue();
        $importRows = QuestionImportController::pruneOldRows();
        $events = AnalyticsEvent::query()->where('created_at', '<', now()->subMonths(13))->delete();

        $this->info("Statistik soal: {$stats}; akun dianonimkan: {$purged}; baris impor dihapus: {$importRows}; event analitik dihapus: {$events}.");

        return self::SUCCESS;
    }
}
