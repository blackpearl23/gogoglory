import type { FaqDTO, LegalDocDTO } from '../contracts/types'

/** Nilai awal pengaturan bantuan (bisa diganti admin tanpa deploy). */
export const SEED_SUPPORT = {
  whatsapp: '6281288312512',
  hours: 'Setiap hari 08.00–21.00 WIB',
}

const f = (id: number, category: FaqDTO['category'], question: string, answer: string): FaqDTO => ({ id: `faq-${id}`, category, question, answer, sortOrder: id, active: true })

/** FAQ awal (PRD Tahap 2 · F4). */
export const SEED_FAQS: FaqDTO[] = [
  f(1, 'Pembayaran', 'Bagaimana cara bayar dengan QRIS?', 'Buka menu **Premium**, pilih paket (Kilat 1 Bulan, Fokus 3 Bulan, atau Juara 1 Tahun), tekan **Bayar dengan QRIS**, lalu pindai kode QRIS dengan aplikasi e-wallet atau mobile banking apa pun (GoPay, OVO, DANA, ShopeePay, BCA, BRI, dan lainnya). Kode berlaku 15 menit. Premium aktif otomatis begitu pembayaran berhasil.'),
  f(2, 'Pembayaran', 'Sudah bayar tapi belum Premium?', 'Tunggu 1–2 menit lalu muat ulang halaman pembayaran. Jika status masih belum berubah, unggah bukti bayar di halaman pembayaran agar admin memverifikasi manual, atau tekan **Chat Admin via WhatsApp**. ID pembayaran otomatis ikut terkirim.'),
  f(3, 'Pembayaran', 'Berapa lama masa aktif Premium?', 'Sesuai paket yang dibeli: **Kilat 30 hari**, **Fokus 90 hari**, atau **Juara 365 hari**, dihitung sejak pembayaran berhasil. Perpanjangan bisa dilakukan mulai 30 hari sebelum masa aktif habis, dan masa baru ditambahkan setelah tanggal berakhir.'),
  f(4, 'Akun', 'Kenapa login ditolak karena batas 3 perangkat?', 'Satu akun hanya bisa aktif di **3 perangkat**. Buka **Akun → Perangkat saya** di salah satu perangkat yang masih masuk lalu tekan **Logout** pada perangkat yang tidak dipakai. Kalau tidak ada perangkat yang bisa dibuka, hubungi admin untuk reset perangkat.'),
  f(5, 'Akun', 'Lupa password, bagaimana?', 'Tekan **Lupa password?** di halaman masuk, isi email akunmu, lalu buka tautan reset di email (berlaku 60 menit). Akun yang dibuat dengan Google tidak punya password; masuk saja dengan tombol Google.'),
  f(6, 'Latihan & Tryout', 'Apa beda mode ujian dan mode belajar?', '**Mode ujian** meniru CAT: pembahasan baru muncul setelah selesai. **Mode belajar** memungkinkan cek jawaban dan pembahasan per soal; jawaban yang sudah dicek terkunci dan timer tetap berjalan.'),
  f(7, 'Skor', 'Bagaimana nilai TKP dihitung?', 'Setiap opsi TKP punya bobot **1 sampai 5**. Tidak ada jawaban bernilai 0; soal kosong bernilai 0. Nilai TKP adalah jumlah bobot opsi yang kamu pilih.'),
  f(8, 'Skor', 'Apakah skor GoGoGlory sama dengan CAT BKN?', 'Penilaian mengikuti aturan resmi yang berlaku (komposisi soal, poin, dan ambang batas), tetapi soalnya berbeda. Skor dan persentil adalah **simulasi**, bukan jaminan kelulusan.'),
  f(9, 'Latihan & Tryout', 'Kalau internet putus saat tryout?', 'Jawabanmu tetap tersimpan di perangkat dan dikirim otomatis saat koneksi kembali. Timer dihitung server, jadi tetap berjalan. Jangan hapus data browser selama tryout berlangsung.'),
  f(10, 'Latihan & Tryout', 'Bagaimana cara melaporkan soal yang salah?', 'Di halaman **pembahasan** (atau setelah cek jawaban di mode belajar), tekan **Laporkan soal**, pilih jenis masalah, dan tulis keterangan singkat. Status laporan bisa dilihat di **Akun → Laporan saya**.'),
]

const TODAY = '2026-12-03T00:00:00.000Z'

/**
 * Draf dokumen legal (PRD Tahap 2 · F5). Isi akhir perlu ditinjau orang yang paham hukum sebelum rilis.
 */
export const SEED_LEGAL: LegalDocDTO[] = [
  {
    type: 'privacy',
    version: 1,
    effectiveAt: TODAY,
    changeSummary: 'Versi pertama Kebijakan Privasi GoGoGlory.',
    content: `## Kebijakan Privasi GoGoGlory

Kebijakan ini menjelaskan data pribadi apa yang kami kumpulkan, untuk apa, dan apa hakmu atas data tersebut, sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.

### Data yang kami kumpulkan

- **Data akun**: nama akun, email, dan password dalam bentuk hash (kami tidak pernah menyimpan password aslimu).
- **Login Google**: ID akun Google, nama, dan email bila kamu masuk dengan Google.
- **Data perangkat**: nama perangkat, browser, dan waktu aktif terakhir (untuk batas 3 perangkat).
- **Riwayat belajar**: jawaban, skor, waktu per soal, bookmark, dan laporan soal yang kamu kirim.
- **Transaksi**: ID pembayaran, nominal, status, waktu, serta bukti bayar bila kamu mengunggahnya.
- **Data penggunaan**: halaman yang dibuka dan performa aplikasi, tanpa nama atau email.

### Untuk apa data dipakai

- Menjalankan layanan: login, latihan, tryout, skor, dan rekomendasi belajar.
- Memproses pembayaran dan mengaktifkan Premium.
- Menjaga keamanan akun (batas perangkat, pencegahan penyalahgunaan).
- Memperbaiki aplikasi (mencari error dan bagian yang lambat).

### Pihak ketiga yang menerima data

- **Payment gateway QRIS**: ID pembayaran dan nominal.
- **Penyedia hosting & database**: menyimpan seluruh data di server.
- **Google**: bila kamu memilih masuk dengan Google.
- **Layanan pemantauan error**: hanya ID akun dan detail teknis error, tanpa email, nama, atau jawaban.

Kami tidak menjual data pribadimu.

### Lama penyimpanan

- Data akun disimpan selama akun aktif.
- Setelah kamu menghapus akun, data pribadi dihapus dalam 7 hari. Riwayat jawaban disimpan dalam bentuk anonim untuk statistik soal.
- Catatan transaksi disimpan untuk keperluan pembukuan, tanpa identitasmu.
- Data penggunaan dihapus otomatis setelah 13 bulan.

### Hak kamu

- **Akses & koreksi**: lihat dan ubah nama akun di menu Akun.
- **Hapus**: hapus akun sendiri di **Akun → Hapus akun**.
- **Tanya**: hubungi kami lewat WhatsApp di halaman Bantuan.

### Kontak

WhatsApp: 0812-8831-2512 · Halaman Bantuan di aplikasi.

Berlaku sejak 3 Desember 2026.`,
  },
  {
    type: 'terms',
    version: 1,
    effectiveAt: TODAY,
    changeSummary: 'Versi pertama Syarat & Ketentuan GoGoGlory.',
    content: `## Syarat & Ketentuan GoGoGlory

Dengan membuat akun, kamu menyetujui ketentuan berikut.

### Layanan & harga

- Akun free bisa dipakai tanpa biaya dengan akses terbatas.
- Premium seharga **Rp10.000 untuk 365 hari** sejak pembayaran berhasil.
- Masa aktif Premium melekat pada akunmu dan **tidak dapat dipindahtangankan**.

### Pengembalian dana

- Pembayaran yang sudah berhasil tidak dapat dikembalikan, kecuali terjadi pembayaran ganda atau Premium tidak aktif karena kesalahan sistem kami.
- Ajukan lewat WhatsApp admin paling lambat 7 hari setelah pembayaran, sertakan ID pembayaran.

### Akun & perangkat

- Satu akun aktif di **maksimal 3 perangkat**.
- Akun untuk pemakaian pribadi. **Dilarang berbagi akun** dengan orang lain.

### Konten

- Seluruh soal, pembahasan, dan materi adalah hak cipta GoGoGlory.
- **Dilarang menyalin, menjual, atau menyebarkan** soal dan pembahasan tanpa izin tertulis.

### Batasan

- GoGoGlory **tidak berafiliasi** dengan BKN maupun KemenPANRB.
- Skor, persentil, dan ranking adalah **simulasi**, bukan jaminan kelulusan seleksi.

### Penonaktifan akun

Kami berhak menonaktifkan akun yang melanggar ketentuan ini, misalnya berbagi akun atau menyebarkan soal.

Berlaku sejak 3 Desember 2026.`,
  },
]

/** Versi 2 Syarat & Ketentuan (8 Des 2026): tiga paket Premium menggantikan harga tunggal. */
const termsV1 = SEED_LEGAL.find((d) => d.type === 'terms' && d.version === 1)!
SEED_LEGAL.push({
  ...termsV1,
  version: 2,
  effectiveAt: '2026-12-08T00:00:00.000Z',
  changeSummary:
    'Harga Premium kini berupa paket: **Kilat 1 Bulan Rp9.900**, **Fokus 3 Bulan Rp19.900**, dan **Juara 1 Tahun Rp49.900**. Pembelian sebelumnya tetap berlaku sampai masa aktifnya habis.',
  content: termsV1.content
    .replace(
      '- Premium seharga **Rp10.000 untuk 365 hari** sejak pembayaran berhasil.',
      '- Premium tersedia dalam paket berjangka, mis. **Kilat 1 Bulan**, **Fokus 3 Bulan**, dan **Juara 1 Tahun**. Harga dan masa aktif tiap paket tercantum di halaman Harga dan halaman Premium saat pembelian.\n- Masa aktif dihitung sejak pembayaran berhasil. Perpanjangan menambahkan masa aktif setelah tanggal berakhir.\n- Pembelian sebelum perubahan harga tetap berlaku sampai masa aktifnya habis.',
    )
    .replace('Berlaku sejak 3 Desember 2026.', 'Berlaku sejak 8 Desember 2026.'),
})
