import type { Material } from '../contracts/types'

export const SEED_MATERIALS: Material[] = [
  {
    id: 'm-01', slug: 'mengenal-skd-cpns', title: 'Mengenal SKD CPNS: Struktur, Skor, dan Ambang Batas',
    category: 'Strategi', subcategory: 'Pengantar', theme: 'Struktur SKD', level: 'Mudah', premium: false, readMinutes: 6,
    source: 'KepmenPANRB No. 321 Tahun 2024',
    content: `Seleksi Kompetensi Dasar (SKD) adalah tahap pertama tes CPNS dengan sistem **Computer Assisted Test (CAT)**. Nilai langsung tampil setelah ujian selesai.

## Komposisi soal (baseline 2024)

| Komponen | Jumlah soal | Nilai maksimum | Ambang batas |
|---|---|---|---|
| TWK | 30 | 150 | 65 |
| TIU | 35 | 175 | 80 |
| TKP | 45 | 225 | 166 |
| Total | 110 | 550 | 311 |

Durasi ujian adalah **100 menit**. Rata-rata waktu per soal kurang dari 55 detik.

## Cara penilaian

- **TWK & TIU**: jawaban benar bernilai 5, salah atau kosong bernilai 0.
- **TKP**: setiap opsi punya bobot 1–5. Tidak ada jawaban yang benar-benar salah, tetapi ada yang paling tepat. Soal kosong bernilai 0.

> Lolos SKD berarti memenuhi ambang batas **setiap** komponen, bukan hanya total. Skor TKP 160 dengan total 400 tetap tidak lolos.

## Strategi umum

- Kerjakan TKP lebih dulu bila Anda cepat membaca, karena bobotnya paling besar.
- Jangan biarkan soal kosong. Untuk TKP, kosong berarti 0, sedangkan jawaban apa pun minimal bernilai 1.
- Tandai soal sulit sebagai **ragu-ragu**, lalu kembali di akhir.

> Parameter di atas adalah baseline dan akan diperbarui setelah aturan resmi tahun seleksi terbit.`,
  },
  {
    id: 'm-02', slug: 'pancasila-sejarah-perumusan', title: 'Sejarah Perumusan Pancasila',
    category: 'TWK', subcategory: 'materi', theme: 'Pancasila', level: 'Mudah', premium: false, readMinutes: 8,
    source: 'Risalah Sidang BPUPKI–PPKI; Setneg RI',
    content: `## Tiga tanggal penting

| Tanggal | Peristiwa |
|---|---|
| 29 Mei – 1 Juni 1945 | Sidang I BPUPKI membahas dasar negara |
| 1 Juni 1945 | Pidato Soekarno, diperingati sebagai Hari Lahir Pancasila |
| 22 Juni 1945 | Panitia Sembilan merumuskan Piagam Jakarta |
| 18 Agustus 1945 | PPKI mengesahkan UUD 1945 beserta rumusan final Pancasila |

## Usulan tokoh

- **Mohammad Yamin** (29 Mei): peri kebangsaan, peri kemanusiaan, peri ketuhanan, peri kerakyatan, kesejahteraan rakyat.
- **Soepomo** (31 Mei): persatuan, kekeluargaan, keseimbangan lahir batin, musyawarah, keadilan rakyat.
- **Soekarno** (1 Juni): kebangsaan, internasionalisme, mufakat, kesejahteraan, ketuhanan. Ia juga menawarkan Trisila dan Ekasila (gotong royong).

## Perubahan sila pertama

Tujuh kata dalam Piagam Jakarta diganti menjadi **"Ketuhanan Yang Maha Esa"** atas usulan Mohammad Hatta setelah menerima aspirasi dari wakil Indonesia bagian timur. Peristiwa ini sering diuji sebagai contoh sikap **mengutamakan persatuan**.

> Tips: soal TWK sering mengecoh antara 1 Juni (lahir), 22 Juni (Piagam Jakarta), dan 18 Agustus (disahkan).`,
  },
  {
    id: 'm-03', slug: 'pasal-penting-uud-1945', title: 'Pasal-Pasal Penting UUD 1945 yang Sering Keluar',
    category: 'TWK', subcategory: 'quick_win', theme: 'UUD 1945', level: 'Sedang', premium: false, readMinutes: 7,
    source: 'UUD NRI Tahun 1945',
    content: `## Bentuk dan kedaulatan

| Pasal | Isi |
|---|---|
| 1 ayat (1) | Negara kesatuan berbentuk republik |
| 1 ayat (2) | Kedaulatan di tangan rakyat, dilaksanakan menurut UUD |
| 1 ayat (3) | Indonesia adalah negara hukum |

## Hak dan kewajiban warga negara

| Pasal | Isi |
|---|---|
| 27 ayat (1) | Kesamaan kedudukan dalam hukum dan pemerintahan |
| 27 ayat (3) | Hak dan wajib ikut serta dalam upaya pembelaan negara |
| 28E | Kebebasan beragama, berpendapat, dan berserikat |
| 30 ayat (1) | Hak dan wajib ikut serta dalam usaha pertahanan dan keamanan |
| 31 ayat (1) | Hak mendapat pendidikan |

## Lembaga peradilan

- **Pasal 24A**: Mahkamah Agung menguji peraturan di bawah undang-undang terhadap undang-undang.
- **Pasal 24B**: Komisi Yudisial mengusulkan pengangkatan hakim agung.
- **Pasal 24C**: Mahkamah Konstitusi menguji undang-undang terhadap UUD dan memutus sengketa hasil pemilu.

## Identitas negara

- Pasal 35: Bendera
- Pasal 36: Bahasa
- Pasal 36A: Lambang
- Pasal 36B: Lagu kebangsaan`,
  },
  {
    id: 'm-04', slug: 'deret-angka-pola-umum', title: 'Deret Angka: 6 Pola yang Paling Sering Muncul',
    category: 'TIU', subcategory: 'materi', theme: 'Deret angka', level: 'Sedang', premium: false, readMinutes: 9,
    source: 'Tim Konten GoGoGlory',
    content: `Deret angka hampir selalu muncul di TIU. Kuncinya adalah **mengenali pola dalam 15 detik pertama**.

## Pola yang sering muncul

- **Aritmetika**: selisih tetap. Contoh: 4, 7, 10, 13 (+3)
- **Bertingkat**: selisihnya membentuk pola. Contoh: 2, 4, 7, 11 (+2, +3, +4)
- **Geometri**: dikali tetap. Contoh: 3, 6, 12, 24 (×2)
- **Campuran**: ×2 + 1. Contoh: 2, 5, 11, 23
- **Fibonacci**: jumlah dua suku sebelumnya. Contoh: 3, 4, 7, 11, 18
- **Lompat (selang-seling)**: dua deret bergantian. Contoh: 1, 10, 3, 20, 5, 30

## Langkah cepat

1. Hitung selisih antarsuku.
2. Jika selisih tidak teratur, cek rasio (pembagian).
3. Jika masih tidak teratur, cek pola selang-seling.

> Deret huruf? Ubah dulu ke angka (A=1, B=2, … Z=26), lalu gunakan langkah yang sama.`,
  },
  {
    id: 'm-05', slug: 'silogisme-tanpa-ribet', title: 'Silogisme Tanpa Ribet',
    category: 'TIU', subcategory: 'quick_win', theme: 'Silogisme', level: 'Sedang', premium: true, readMinutes: 10,
    source: 'Tim Konten GoGoGlory',
    content: `## Rumus inti

| Premis 1 | Premis 2 | Kesimpulan |
|---|---|---|
| Semua A adalah B | Semua B adalah C | Semua A adalah C |
| Semua A adalah B | Sebagian C adalah A | Sebagian C adalah B |
| Semua A adalah B | Tidak ada B yang C | Tidak ada A yang C |

## Jebakan umum

- "Semua A adalah B" **tidak** berarti "Semua B adalah A".
- Dua premis "sebagian" tidak dapat ditarik kesimpulannya.

> Gambar diagram Venn sederhana di kertas coretan. Hanya butuh 10 detik dan menghindari jebakan.`,
  },
  {
    id: 'm-06', slug: 'enam-aspek-tkp', title: 'Enam Aspek TKP dan Cara Memilih Jawaban Bernilai 5',
    category: 'TKP', subcategory: 'materi', theme: 'Aspek TKP', level: 'Mudah', premium: false, readMinutes: 8,
    source: 'Kisi-kisi TKP — KepmenPANRB No. 321 Tahun 2024',
    content: `## Aspek yang diukur

- Pelayanan publik
- Jejaring kerja
- Sosial budaya
- Teknologi informasi dan komunikasi
- Profesionalisme
- Anti radikalisme

## Ciri jawaban bernilai 5

- **Proaktif**: mengambil inisiatif tanpa menunggu perintah.
- **Solutif**: menyelesaikan akar masalah, bukan hanya gejalanya.
- **Sesuai aturan**: tidak melanggar prosedur demi menyenangkan pihak tertentu.
- **Kolaboratif**: melibatkan pihak terkait dengan komunikasi yang baik.

## Ciri jawaban bernilai rendah

- Menghindar, menolak, atau menunda.
- Melanggar aturan, walaupun niatnya baik.
- Emosional atau menyalahkan orang lain.

> Ingat: tidak ada jawaban 0 di TKP, kecuali dibiarkan kosong. Jangan pernah mengosongkan soal TKP.`,
  },
  {
    id: 'm-07', slug: 'manajemen-waktu-cat', title: 'Manajemen Waktu 100 Menit di CAT',
    category: 'Strategi', subcategory: 'Waktu', theme: 'Manajemen waktu', level: 'Mudah', premium: true, readMinutes: 5,
    source: 'Tim Konten GoGoGlory',
    content: `## Pembagian waktu yang disarankan

| Bagian | Waktu | Catatan |
|---|---|---|
| TKP (45 soal) | 30 menit | Baca cepat, pilih yang paling proaktif |
| TWK (30 soal) | 20 menit | Hafalan: langsung jawab atau tandai |
| TIU (35 soal) | 40 menit | Lewati hitungan panjang terlebih dulu |
| Review | 10 menit | Kembali ke soal ragu-ragu |

## Aturan 60 detik

Jika dalam 60 detik belum menemukan arah jawaban, **tandai ragu-ragu dan lanjutkan**.`,
  },
  {
    id: 'm-08', slug: 'ringkasan-wawasan-nusantara', title: 'Ringkasan Wawasan Nusantara & Ketahanan Nasional',
    category: 'TWK', subcategory: 'quick_win', theme: 'Wawasan Nusantara', level: 'Sedang', premium: true, readMinutes: 7,
    source: 'Lemhannas RI',
    content: `## Wawasan Nusantara

Cara pandang bangsa Indonesia tentang diri dan lingkungannya, mengutamakan persatuan dan kesatuan wilayah.

- **Deklarasi Djuanda (1957)**: prinsip negara kepulauan.
- **UNCLOS 1982**: pengakuan internasional atas konsep negara kepulauan.

## Asta Gatra

| Tri Gatra (alamiah) | Panca Gatra (sosial) |
|---|---|
| Geografi | Ideologi |
| Demografi | Politik |
| Sumber kekayaan alam | Ekonomi |
| | Sosial budaya |
| | Pertahanan keamanan |`,
  },
  {
    id: 'm-09', slug: 'pengantar-skb', title: 'Pengantar SKB: Apa yang Diujikan?',
    category: 'SKB', subcategory: 'Pengantar', theme: 'Gambaran umum', level: 'Mudah', premium: true, readMinutes: 4,
    source: 'Tim Konten GoGoGlory',
    content: `Seleksi Kompetensi Bidang (SKB) menguji kompetensi teknis sesuai jabatan yang dilamar.

> Katalog SKB per jabatan akan hadir pada fase berikutnya. Saat ini tersedia pengantar umum.`,
  },
]
