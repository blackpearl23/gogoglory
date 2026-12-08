import type { QuestionSubcategory } from '../contracts/types'

/**
 * Subkategori bank soal. Lima/enam pertama per kategori adalah daftar baku;
 * admin dapat menambah subkategori baru (id baru) dari form Bank Soal.
 * Daftar baku yang sama ditanam oleh migration backend.
 */
export const SEED_SUBCATEGORIES: QuestionSubcategory[] = [
  { id: 'twk-pancasila-uud', category: 'TWK', name: 'Pancasila & UUD 1945' },
  { id: 'twk-sejarah', category: 'TWK', name: 'Sejarah' },
  { id: 'twk-wawasan-nusantara', category: 'TWK', name: 'Wawasan Nusantara' },
  { id: 'twk-bela-negara', category: 'TWK', name: 'Bela Negara' },
  { id: 'twk-nilai-asn', category: 'TWK', name: 'Nilai-nilai ASN' },

  { id: 'tiu-deret-angka', category: 'TIU', name: 'Deret Angka' },
  { id: 'tiu-aritmatika-sosial', category: 'TIU', name: 'Aritmatika Sosial' },
  { id: 'tiu-soal-cerita', category: 'TIU', name: 'Soal Cerita' },
  { id: 'tiu-peluang', category: 'TIU', name: 'Peluang' },
  { id: 'tiu-statistik', category: 'TIU', name: 'Statistik' },
  // Tambahan (contoh hasil "+ Tambah subkategori") untuk soal verbal & logika yang sudah ada.
  { id: 'tiu-verbal', category: 'TIU', name: 'Verbal' },
  { id: 'tiu-logika', category: 'TIU', name: 'Logika' },

  { id: 'tkp-pelayanan-publik', category: 'TKP', name: 'Pelayanan Publik' },
  { id: 'tkp-budaya-organisasi', category: 'TKP', name: 'Budaya Organisasi' },
  { id: 'tkp-berakhlak', category: 'TKP', name: 'berAKHLAK' },
  { id: 'tkp-pengenalan-diri', category: 'TKP', name: 'Pengenalan Diri' },
  { id: 'tkp-anti-radikalisme', category: 'TKP', name: 'Anti Radikalisme' },
  { id: 'tkp-profesionalisme', category: 'TKP', name: 'Profesionalisme' },
]

/** Pemetaan subkategori teks bebas lama → id subkategori baru. */
export const LEGACY_SUBCATEGORY: Record<string, string> = {
  'TWK|Pancasila': 'twk-pancasila-uud',
  'TWK|UUD 1945': 'twk-pancasila-uud',
  'TWK|Bhinneka Tunggal Ika': 'twk-pancasila-uud',
  'TWK|Bahasa Negara': 'twk-pancasila-uud',
  'TWK|Sejarah Pergerakan': 'twk-sejarah',
  'TWK|Wawasan Nusantara': 'twk-wawasan-nusantara',
  'TWK|Ketahanan Nasional': 'twk-wawasan-nusantara',
  'TWK|Bela Negara': 'twk-bela-negara',
  'TWK|Nasionalisme': 'twk-bela-negara',
  'TWK|Integritas': 'twk-nilai-asn',
  'TIU|Deret Angka': 'tiu-deret-angka',
  'TIU|Aritmetika': 'tiu-aritmatika-sosial',
  'TIU|Aritmetika Sosial': 'tiu-aritmatika-sosial',
  'TIU|Perbandingan': 'tiu-aritmatika-sosial',
  'TIU|Soal Cerita': 'tiu-soal-cerita',
  'TIU|Kecepatan': 'tiu-soal-cerita',
  'TIU|Statistika': 'tiu-statistik',
  'TIU|Analogi': 'tiu-verbal',
  'TIU|Antonim': 'tiu-verbal',
  'TIU|Sinonim': 'tiu-verbal',
  'TIU|Silogisme': 'tiu-logika',
  'TIU|Penalaran Analitis': 'tiu-logika',
  'TIU|Deret Huruf': 'tiu-logika',
  'TKP|Pelayanan Publik': 'tkp-pelayanan-publik',
  'TKP|Jejaring Kerja': 'tkp-budaya-organisasi',
  'TKP|Sosial Budaya': 'tkp-budaya-organisasi',
  'TKP|Teknologi Informasi dan Komunikasi': 'tkp-profesionalisme',
  'TKP|Profesionalisme': 'tkp-profesionalisme',
  'TKP|Anti Radikalisme': 'tkp-anti-radikalisme',
}
