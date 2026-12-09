// GitHub Pages tidak punya rewrite SPA: salin index.html ke 404.html agar
// URL seperti /dashboard tetap memuat aplikasi saat dibuka langsung / di-refresh.
// .nojekyll mencegah Jekyll mengabaikan file berawalan garis bawah.
import { copyFileSync, writeFileSync } from 'node:fs'

copyFileSync('dist/index.html', 'dist/404.html')
writeFileSync('dist/.nojekyll', '')
console.log('dist/404.html dan dist/.nojekyll dibuat')
