/**
 * Impor soal massal via CSV (PRD Tahap 2 · F3).
 * Dipakai mock server; aturan yang sama ada di backend (App\Services\Import\QuestionCsvImporter).
 *
 * Alur: teks → baris & sel (parser RFC 4180, pemisah , atau ;) → header dipetakan ke field
 * (tidak peka huruf besar/spasi, alias diterima) → setiap baris divalidasi → pratinjau.
 */
import type { ImportRowData, ImportRowDTO, ImportRowStatus } from '../../contracts/types'

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024
export const IMPORT_MAX_ROWS = 1000

const KEYS = ['a', 'b', 'c', 'd', 'e'] as const

/** Kolom template (urutan template unduhan). */
export const TEMPLATE_COLUMNS = [
  'kode_soal', 'kategori', 'subkategori', 'jenis', 'level', 'akses', 'teks_soal',
  'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'kunci',
  'bobot_a', 'bobot_b', 'bobot_c', 'bobot_d', 'bobot_e',
  'pembahasan', 'pembahasan_a', 'pembahasan_b', 'pembahasan_c', 'pembahasan_d', 'pembahasan_e',
  'referensi', 'gambar_soal', 'tag',
]

const REQUIRED = ['kategori', 'subkategori', 'jenis', 'level', 'akses', 'teks_soal', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'pembahasan']

const ALIASES: Record<string, string> = {
  soal: 'teks_soal', pertanyaan: 'teks_soal', teks: 'teks_soal',
  jawaban: 'kunci', kunci_jawaban: 'kunci',
  kode: 'kode_soal', id_soal: 'kode_soal',
  category: 'kategori', sub_kategori: 'subkategori', subcategory: 'subkategori',
  tipe: 'jenis', type: 'jenis', tingkat: 'level', tingkat_kesulitan: 'level', access: 'akses',
  penjelasan: 'pembahasan', explanation: 'pembahasan', sumber: 'referensi', reference: 'referensi',
  gambar: 'gambar_soal', image: 'gambar_soal', tags: 'tag',
}

export const TEMPLATE_EXAMPLE_ROWS: string[][] = [
  [
    'TWK-UUD-001', 'TWK', 'Pancasila & UUD 1945', 'latihan', 'Mudah', 'free',
    'Ketentuan "Negara Indonesia adalah negara hukum" tercantum dalam UUD NRI 1945 …',
    'Pasal 1 ayat (1)', 'Pasal 1 ayat (2)', 'Pasal 1 ayat (3)', 'Pasal 27 ayat (1)', 'Pasal 28D ayat (1)', 'C',
    '', '', '', '', '',
    'Pasal 1 ayat (3) menegaskan bahwa Indonesia adalah negara hukum.', '', '', '', '', '',
    'UUD NRI 1945 Pasal 1', '', 'konstitusi|negara-hukum',
  ],
  [
    'TKP-PEL-001', 'TKP', 'Pelayanan Publik', 'latihan', 'Sedang', 'free',
    'Seorang warga marah di loket karena antrean lambat. Sikap Anda …',
    'Meminta warga menunggu', 'Mendengarkan lalu menjelaskan kendala dan memberi solusi', 'Memanggil atasan', 'Menyuruh warga datang besok', 'Mempercepat layanan untuk warga itu saja', '',
    '2', '5', '3', '1', '4',
    'Opsi B paling menunjukkan empati sekaligus memberi solusi tanpa melanggar aturan antrean.',
    'Pasif, masalah tidak selesai.', 'Empati + solusi: bobot tertinggi.', 'Melempar tanggung jawab terlalu cepat.', 'Menolak melayani.', 'Tidak adil bagi warga lain.',
    'Permen PANRB tentang Standar Pelayanan', '', 'pelayanan|empati',
  ],
]

const csvCell = (v: string) => (/[",;\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
export const toCsv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n'

export function templateCsv() {
  return '﻿' + toCsv([TEMPLATE_COLUMNS, ...TEMPLATE_EXAMPLE_ROWS])
}

/** Pemisah ditebak dari baris header: yang paling banyak muncul di luar tanda kutip. */
export function detectDelimiter(text: string): ',' | ';' {
  let comma = 0
  let semi = 0
  let quoted = false
  for (const ch of text) {
    if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === '\n' || ch === '\r')) break
    else if (!quoted && ch === ',') comma++
    else if (!quoted && ch === ';') semi++
  }
  return semi > comma ? ';' : ','
}

/** Parser CSV (RFC 4180): sel berkutip boleh berisi pemisah, baris baru, dan "" sebagai tanda kutip. */
export function parseCsv(text: string, delimiter: ',' | ';'): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export const normalizeHeader = (h: string) => {
  const k = h.replace(/^﻿/, '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  return ALIASES[k] ?? k
}

/** Teks dibersihkan: trim + buang karakter kontrol (kecuali baris baru & tab). Disimpan sebagai teks polos. */
export const clean = (s: string | undefined) => (s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()

/** Normalisasi untuk deteksi duplikat: huruf kecil, tanpa spasi & tanda baca. */
export const normalizeText = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

export interface ImportContext {
  /** Subkategori yang ada: kunci `${kategori}|${nama huruf kecil}`. */
  subcategories: { category: string; name: string }[]
  existingCodes: Set<string>
  existingTexts: Set<string>
}

export interface ParsedImport {
  delimiter: ',' | ';'
  headers: string[]
  unknownColumns: string[]
  missingColumns: string[]
  rows: { row: number; data: ImportRowData }[]
}

export function readImport(text: string): ParsedImport {
  const body = text.replace(/^﻿/, '')
  const delimiter = detectDelimiter(body)
  const table = parseCsv(body, delimiter)
  const headers = (table[0] ?? []).map(normalizeHeader)
  const known = new Set(TEMPLATE_COLUMNS)
  const unknownColumns = (table[0] ?? []).filter((_, i) => headers[i] && !known.has(headers[i])).map((h) => h.trim())
  const missingColumns = REQUIRED.filter((c) => !headers.includes(c))
  const rows = table.slice(1).map((cells, i) => {
    const get = (col: string) => {
      const idx = headers.indexOf(col)
      return idx < 0 ? '' : clean(cells[idx])
    }
    return {
      row: i + 2, // nomor baris di file (header = baris 1)
      data: {
        externalCode: get('kode_soal'),
        category: get('kategori').toUpperCase(),
        subcategory: get('subkategori'),
        type: get('jenis').toLowerCase(),
        level: get('level'),
        access: get('akses').toLowerCase(),
        text: get('teks_soal'),
        options: KEYS.map((k) => get(`opsi_${k}`)),
        answer: get('kunci').toUpperCase(),
        scores: KEYS.map((k) => get(`bobot_${k}`)),
        explanation: get('pembahasan'),
        optionExplanations: KEYS.map((k) => get(`pembahasan_${k}`)),
        reference: get('referensi'),
        imageUrl: get('gambar_soal'),
        tags: get('tag').split('|').map((t) => t.trim()).filter(Boolean),
      },
    }
  })
  return { delimiter, headers, unknownColumns, missingColumns, rows }
}

const LEVEL_MAP: Record<string, string> = { mudah: 'Mudah', sedang: 'Sedang', sulit: 'Sulit' }
export const canonicalLevel = (l: string) => LEVEL_MAP[l.toLowerCase()] ?? l

export function validateRows(parsed: ParsedImport, ctx: ImportContext, opts: { mode: 'add' | 'upsert'; autoCreateSubcategory: boolean }): ImportRowDTO[] {
  const seenCodes = new Map<string, number>()
  parsed.rows.forEach((r) => r.data.externalCode && seenCodes.set(r.data.externalCode.toUpperCase(), (seenCodes.get(r.data.externalCode.toUpperCase()) ?? 0) + 1))
  return parsed.rows.map(({ row, data: d }) => {
    const errors: string[] = []
    const warnings: string[] = []
    const isTkp = d.category === 'TKP'

    if (!d.category) errors.push('Kolom kategori kosong.')
    else if (!['TWK', 'TIU', 'TKP'].includes(d.category)) errors.push(`Kategori "${d.category}" tidak dikenal (TWK/TIU/TKP).`)
    if (!d.subcategory) errors.push('Kolom subkategori kosong.')
    else if (['TWK', 'TIU', 'TKP'].includes(d.category)) {
      const own = ctx.subcategories.some((s) => s.category === d.category && s.name.toLowerCase() === d.subcategory.toLowerCase())
      const other = ctx.subcategories.find((s) => s.category !== d.category && s.name.toLowerCase() === d.subcategory.toLowerCase())
      if (!own && other) errors.push(`Subkategori "${d.subcategory}" milik kategori ${other.category}.`)
      else if (!own && !opts.autoCreateSubcategory) errors.push(`Subkategori "${d.subcategory}" belum ada. Centang "buat subkategori otomatis" atau tambahkan dulu di admin.`)
      else if (!own) warnings.push(`Subkategori "${d.subcategory}" akan dibuat.`)
    }
    if (!d.type) errors.push('Kolom jenis kosong.')
    else if (!['latihan', 'tryout'].includes(d.type)) errors.push(`Jenis "${d.type}" tidak dikenal (latihan/tryout).`)
    if (!d.level) errors.push('Kolom level kosong.')
    else if (!LEVEL_MAP[d.level.toLowerCase()]) errors.push(`Level "${d.level}" tidak dikenal (Mudah/Sedang/Sulit).`)
    if (!d.access) errors.push('Kolom akses kosong.')
    else if (!['free', 'premium'].includes(d.access)) errors.push(`Akses "${d.access}" tidak dikenal (free/premium).`)
    if (!d.text) errors.push('Teks soal kosong.')
    else if (d.text.length > 5000) errors.push('Teks soal lebih dari 5.000 karakter.')
    d.options.forEach((o, i) => {
      if (!o) errors.push(`Opsi ${KEYS[i].toUpperCase()} kosong.`)
      else if (o.length > 1000) errors.push(`Opsi ${KEYS[i].toUpperCase()} lebih dari 1.000 karakter.`)
    })
    if (!d.explanation) errors.push('Pembahasan kosong.')
    else if (d.explanation.length < 30) warnings.push('Pembahasan kurang dari 30 karakter.')

    if (isTkp) {
      const nums = d.scores.map((s) => (/^\d+$/.test(s) ? Number(s) : NaN))
      if (d.scores.some((s) => s === '')) errors.push('TKP: kelima bobot wajib diisi.')
      else if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 5)) errors.push('TKP: bobot harus bilangan bulat 1–5.')
      else if (new Set(nums).size !== 5) errors.push('TKP: kelima bobot harus berbeda (tepat satu bernilai 5).')
      if (d.answer) warnings.push('TKP tidak memakai kunci; kolom kunci diabaikan.')
    } else if (['TWK', 'TIU'].includes(d.category)) {
      if (!/^[A-E]$/.test(d.answer)) errors.push('Kunci harus A–E untuk TWK/TIU.')
      if (d.scores.some(Boolean)) warnings.push('TWK/TIU tidak memakai bobot; kolom bobot diabaikan.')
    }

    if (d.externalCode) {
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(d.externalCode)) errors.push('kode_soal hanya boleh huruf, angka, - dan _ (maks 40).')
      if ((seenCodes.get(d.externalCode.toUpperCase()) ?? 0) > 1) errors.push(`kode_soal "${d.externalCode}" muncul lebih dari sekali di file ini.`)
      if (opts.mode === 'add' && ctx.existingCodes.has(d.externalCode.toUpperCase())) errors.push(`kode_soal "${d.externalCode}" sudah ada. Pilih mode "Tambah & perbarui" untuk memperbaruinya.`)
    }
    if (d.imageUrl && !/^https:\/\/\S+$/i.test(d.imageUrl)) errors.push('gambar_soal harus URL https://.')
    const updating = opts.mode === 'upsert' && d.externalCode && ctx.existingCodes.has(d.externalCode.toUpperCase())
    if (d.text && !updating && ctx.existingTexts.has(normalizeText(d.text))) warnings.push('Teks soal sangat mirip soal yang sudah ada (kemungkinan duplikat).')

    const status: ImportRowStatus = errors.length ? 'error' : warnings.length ? 'peringatan' : 'valid'
    return { row, status, messages: [...errors, ...warnings], data: d }
  })
}

/** CSV baris gagal: kolom template + kolom "error" agar admin cukup memperbaiki lalu mengunggah ulang. */
export function errorsCsv(rows: ImportRowDTO[]) {
  const out = rows
    .filter((r) => r.status === 'error')
    .map(({ data: d, messages }) => [
      d.externalCode, d.category, d.subcategory, d.type, d.level, d.access, d.text, ...d.options, d.answer, ...d.scores,
      d.explanation, ...d.optionExplanations, d.reference, d.imageUrl, d.tags.join('|'), messages.join(' | '),
    ])
  return '﻿' + toCsv([[...TEMPLATE_COLUMNS, 'error'], ...out])
}
