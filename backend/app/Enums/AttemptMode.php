<?php

namespace App\Enums;

enum AttemptMode: string
{
    /** Pembahasan muncul setelah attempt selesai. */
    case Ujian = 'ujian';

    /** Pembahasan bisa dicek per soal; jawaban lalu terkunci. */
    case Belajar = 'belajar';
}
