<?php

namespace App\Enums;

enum QuestionCategory: string
{
    case Twk = 'TWK';
    case Tiu = 'TIU';
    case Tkp = 'TKP';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
