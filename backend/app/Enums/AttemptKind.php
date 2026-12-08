<?php

namespace App\Enums;

enum AttemptKind: string
{
    /** Paket latihan atau latihan bebas per kategori. */
    case Latihan = 'latihan';

    /** Paket tryout yang disusun admin. */
    case Tryout = 'tryout';

    /** Simulasi CAT mengikuti konfigurasi resmi — satu-satunya yang layak ranking. */
    case TryoutCat = 'tryout-cat';

    /** Tryout dengan jumlah soal & durasi pilihan pengguna. */
    case TryoutBebas = 'tryout-bebas';

    /** Latihan ulang dari Bank Kesalahan / bookmark: tidak dihitung untuk persentil. */
    case LatihanUlang = 'latihan-ulang';

    public function isTryout(): bool
    {
        return $this !== self::Latihan && $this !== self::LatihanUlang;
    }
}
