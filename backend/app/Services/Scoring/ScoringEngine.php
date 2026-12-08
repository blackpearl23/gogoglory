<?php

namespace App\Services\Scoring;

use App\Enums\QuestionCategory;
use App\Models\Question;
use App\Models\ScoringConfig;

/**
 * Mesin scoring berbasis konfigurasi — tidak ada angka yang di-hardcode.
 * Bila jumlah soal per komponen berbeda dari komposisi resmi (latihan, tryout mini),
 * ambang batas diskalakan proporsional agar status lulus tetap bermakna.
 */
class ScoringEngine
{
    public function pointsFor(Question $question, ?string $userKey, ScoringConfig $config): int
    {
        if ($userKey === null || $userKey === '') {
            return 0;
        }

        if ($question->category === QuestionCategory::Tkp) {
            return $question->scoreMap()[$userKey] ?? 0;
        }

        return $userKey === $question->answer ? $config->correct_point : $config->wrong_point;
    }

    /**
     * Benar untuk TWK/TIU; untuk TKP berarti memilih opsi berbobot maksimum.
     */
    public function isBest(Question $question, ?string $userKey, ScoringConfig $config): bool
    {
        if ($userKey === null || $userKey === '') {
            return false;
        }

        if ($question->category === QuestionCategory::Tkp) {
            return $this->pointsFor($question, $userKey, $config) === $config->tkp_max;
        }

        return $userKey === $question->answer;
    }

    public function maxFor(Question $question, ScoringConfig $config): int
    {
        return $question->category === QuestionCategory::Tkp ? $config->tkp_max : $config->correct_point;
    }

    /**
     * @param  iterable<Question>  $questions
     * @param  array<string, string>  $answers
     * @return array{perCat: array<string, array{count: int, score: int, max: int, correct: int, wrong: int, empty: int, passing: int}>, total: int, maxTotal: int, passingTotal: int, passed: bool, correct: int, wrong: int, empty: int, usedSec: int, scaled: bool}
     */
    public function score(iterable $questions, array $answers, ScoringConfig $config, int $usedSeconds): array
    {
        $perCat = [];
        $count = 0;

        foreach ($questions as $question) {
            $category = $question->category->value;
            $perCat[$category] ??= ['count' => 0, 'score' => 0, 'max' => 0, 'correct' => 0, 'wrong' => 0, 'empty' => 0, 'passing' => 0];
            $answer = $answers[$question->id] ?? null;

            $perCat[$category]['count']++;
            $perCat[$category]['max'] += $this->maxFor($question, $config);
            $perCat[$category]['score'] += $this->pointsFor($question, $answer, $config);

            if ($answer === null || $answer === '') {
                $perCat[$category]['empty']++;
            } elseif ($this->isBest($question, $answer, $config)) {
                $perCat[$category]['correct']++;
            } else {
                $perCat[$category]['wrong']++;
            }
            $count++;
        }

        $totals = ['total' => 0, 'maxTotal' => 0, 'correct' => 0, 'wrong' => 0, 'empty' => 0];
        $scaled = false;
        $allCategoriesPass = true;

        foreach ($perCat as $category => &$result) {
            $official = max(1, (int) ($config->composition[$category] ?? 0));
            $scaled = $scaled || $result['count'] !== $official;
            $result['passing'] = (int) ceil((($config->passing[$category] ?? 0) * $result['count'] / $official) - 1e-9);
            $allCategoriesPass = $allCategoriesPass && $result['score'] >= $result['passing'];

            $totals['total'] += $result['score'];
            $totals['maxTotal'] += $result['max'];
            $totals['correct'] += $result['correct'];
            $totals['wrong'] += $result['wrong'];
            $totals['empty'] += $result['empty'];
        }
        unset($result);

        // Ambang kumulatif hanya relevan bila memuat lebih dari satu komponen.
        $passingTotal = count($perCat) > 1
            ? (int) ceil((($config->passing['total'] ?? 0) * $count / max(1, $config->totalQuestions())) - 1e-9)
            : 0;

        return [
            'perCat' => $perCat,
            ...$totals,
            'passingTotal' => $passingTotal,
            'passed' => $allCategoriesPass && $totals['total'] >= $passingTotal,
            'usedSec' => $usedSeconds,
            'scaled' => $scaled,
        ];
    }
}
