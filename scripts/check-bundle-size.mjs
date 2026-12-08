/**
 * PRD Tahap 2 · F6: JS awal halaman peserta (gzip) harus < 200 KB.
 * Dihitung dari index.html hasil build: script entry + modulepreload. Chunk admin (lazy) tidak termasuk.
 * Pakai: `npm run build:check` (CI gagal bila lewat batas).
 */
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

const LIMIT_KB = Number(process.env.BUNDLE_LIMIT_KB ?? 200)
const dist = new URL('../dist/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const files = [...html.matchAll(/(?:src|href)="\/?([^"]+\.js)"/g)].map((m) => m[1])
let total = 0
for (const f of new Set(files)) {
  const kb = gzipSync(readFileSync(join(dist, f))).length / 1024
  total += kb
  console.log(`${f.padEnd(40)} ${kb.toFixed(1)} KB gzip`)
}
console.log(`Total JS awal: ${total.toFixed(1)} KB gzip (batas ${LIMIT_KB} KB)`)
if (total > LIMIT_KB) {
  console.error('✗ Melebihi batas ukuran bundle awal.')
  process.exit(1)
}
