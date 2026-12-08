import type { PremiumPlan } from '../contracts/types'

const PREMIUM_FEATURES = [
  'Seluruh bank soal TWK, TIU, TKP',
  'Semua tryout & Simulasi CAT',
  'Pembahasan lengkap setiap soal',
  'Materi premium, hafalan & strategi',
  'Bank Kesalahan & analisis waktu',
]

/**
 * Paket awal (keputusan pemilik produk, 8 Des 2026). Setelah rilis, admin mengubahnya lewat menu Paket Premium.
 * Diekspor ke backend (database/seeders/data/plans.json) dengan `npm run export:seed`.
 */
export const SEED_PLANS: PremiumPlan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    durationDays: 0,
    description: 'Coba dulu tanpa bayar.',
    tagline: 'Mulai latihan SKD gratis, tanpa kartu kredit.',
    features: ['Materi pengantar', 'Paket latihan & tryout mini terbatas', 'Contoh pembahasan 5 soal per hari', 'Progress & rekomendasi belajar'],
    badge: '',
    highlight: false,
    sortOrder: 0,
    active: true,
  },
  {
    id: 'kilat',
    name: 'Kilat 1 Bulan',
    price: 9_900,
    durationDays: 30,
    description: 'Untuk yang ujiannya tinggal beberapa minggu lagi.',
    tagline: 'Ujian sebentar lagi? Buka semua soal 30 hari cuma Rp9.900.',
    features: PREMIUM_FEATURES,
    badge: '',
    highlight: false,
    sortOrder: 1,
    active: true,
  },
  {
    id: 'fokus',
    name: 'Fokus 3 Bulan',
    price: 19_900,
    durationDays: 90,
    description: 'Persiapan SKD paling pas: 3 bulan penuh sampai hari ujian.',
    tagline: 'Siap SKD dalam 3 bulan: semua soal, tryout & pembahasan cuma Rp19.900.',
    features: PREMIUM_FEATURES,
    badge: 'Paling banyak dipilih',
    highlight: true,
    sortOrder: 2,
    active: true,
  },
  {
    id: 'juara',
    name: 'Juara 1 Tahun',
    price: 49_900,
    durationDays: 365,
    description: 'Untuk yang mulai dari awal atau ingin mengulang tahun depan.',
    tagline: 'Paling hemat: akses penuh setahun cuma Rp49.900.',
    features: PREMIUM_FEATURES,
    badge: 'Paling hemat',
    highlight: false,
    sortOrder: 3,
    active: true,
  },
]
