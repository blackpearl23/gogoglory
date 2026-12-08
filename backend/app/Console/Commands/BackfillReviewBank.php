<?php

namespace App\Console\Commands;

use App\Enums\AttemptStatus;
use App\Models\Attempt;
use App\Models\ScoringConfig;
use App\Models\UserQuestionProgress;
use App\Services\Exam\AttemptService;
use App\Services\Exam\ReviewBankService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;

#[Signature('gogoglory:backfill-review-bank')]
#[Description('Sekali jalan saat rilis Tahap 2: isi Bank Kesalahan dari riwayat attempt yang sudah selesai')]
class BackfillReviewBank extends Command
{
    public function handle(AttemptService $attempts, ReviewBankService $bank): int
    {
        $configs = ScoringConfig::query()->get()->keyBy('id');
        UserQuestionProgress::query()->delete();
        $count = 0;

        Attempt::query()->where('status', AttemptStatus::Submitted)->orderBy('finished_at')->orderBy('id')
            ->chunk(100, function (Collection $chunk) use ($attempts, $bank, $configs, &$count) {
                foreach ($chunk as $attempt) {
                    $threshold = (int) ($configs->get($attempt->scoring_config_id)?->tkp_review_threshold ?? 4);
                    foreach ($attempts->questionsFor($attempt) as $question) {
                        $bank->record($attempt->user_id, $attempt->id, $question, $attempt->answers[$question->id] ?? null, $threshold, $attempt->finished_at);
                    }
                    $count++;
                }
            });

        $this->info("Attempt diproses: {$count}; baris Bank Kesalahan: ".UserQuestionProgress::query()->count().'.');

        return self::SUCCESS;
    }
}
