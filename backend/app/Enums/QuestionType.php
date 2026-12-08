<?php

namespace App\Enums;

/**
 * Jenis soal: menentukan soal tampil di modul Latihan atau Tryout (simulasi CAT & tryout bebas).
 */
enum QuestionType: string
{
    case Latihan = 'latihan';
    case Tryout = 'tryout';
}
