# GoGoGlory

Bimbel online CPNS & PPPK. Dibangun **contract-first**: frontend (React) berbicara ke API melalui kontrak REST yang sama, baik ke *mock server* di browser maupun ke backend Laravel di `backend/`.

## Menjalankan

### Frontend saja (mock API di browser)

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + bundle produksi
```

### Demo publik di GitHub Pages

https://blackpearl23.github.io/gogoglory/ — dibangun dengan `npm run build:pages` (mode `pages`: mock API + panel demo, base `/gogoglory/`) dan di-deploy otomatis oleh `.github/workflows/pages.yml` setiap push ke `main`. Syarat sekali saja: **Settings → Pages → Source: GitHub Actions**.

### Frontend + backend Laravel

Butuh Docker. PHP/Composer berjalan di container `docker/php` (PHP 8.4).

```bash
docker compose up -d                               # db (PostgreSQL 17), api (:8010), scheduler
docker compose exec api php artisan migrate:fresh --seed   # skema + konten + data demo
npm run dev:api                                    # frontend → http://localhost:8010/api/v1
```

- Tes backend: `docker compose exec api php artisan test` (SQLite in-memory; ada pengaman agar tidak menyentuh DB dev).
- Port API bisa diubah: `API_PORT=8020 docker compose up -d` (lalu sesuaikan `.env.api`).
- Jaringan dengan proxy HTTPS (mis. Zscaler): taruh root CA `.crt` di `docker/php/certs/` (di-gitignore) lalu `docker compose build`.
- Bank soal & materi dikelola di `src/mocks/*.ts`; sinkronkan ke seeder backend dengan `npm run export:seed`.

### Backend: ringkasan arsitektur

| Bagian | Lokasi |
|---|---|
| Route `/api/v1/*` | `backend/routes/api.php` |
| Auth per perangkat (Sanctum, maks. 3, ke-4 ditolak) | `app/Services/Auth/DeviceSessionService.php`, `app/Http/Middleware/EnsureDeviceSession.php` |
| Mesin ujian: timer otoritatif server, jeda, batas 24 jam, row lock | `app/Services/Exam/AttemptService.php` |
| DTO ujian (tanpa kunci jawaban), hasil, pembahasan | `app/Services/Exam/ExamPresenter.php` |
| Scoring berbasis konfigurasi (TKP 1–5) | `app/Services/Scoring/ScoringEngine.php` |
| Rekomendasi dashboard (PRD 8.6) | `app/Services/Dashboard/DashboardService.php` |
| Pembayaran: kontrak gateway + driver `mock` + webhook HMAC | `app/Services/Payments/*` |
| Sweep tiap menit (timeout, jeda > 24 jam, pembayaran kedaluwarsa) | `app/Console/Commands/SweepExpiredState.php`, `routes/console.php` |
| Aturan bisnis via env (`GGG_*`) | `config/gogoglory.php` |

Menambah gateway QRIS asli: implementasikan `PaymentGateway` (buat tagihan + verifikasi webhook), daftarkan di `AppServiceProvider`, set `GGG_PAYMENT_DRIVER`. Webhook masuk ke `POST /api/v1/webhooks/qris`.

### Akun demo

| Peran | Email | Password |
|---|---|---|
| Peserta free | peserta@gogoglory.id | demo123 |
| Peserta premium | premium@gogoglory.id | demo123 |
| Sudah 3 perangkat (uji tolak login ke-4) | penuh@gogoglory.id | demo123 |
| Admin | admin@gogoglory.id | admin123 |

Tombol **Demo** (pojok kanan bawah) dipakai untuk mensimulasikan koneksi putus dan mereset data. Semua data mock tersimpan di `localStorage` browser.

## Keputusan produk yang diterapkan

| Topik | Keputusan |
|---|---|
| Nama | GoGoGlory di semua UI, logo, dan domain (gogoglory.id) |
| Ranking di MVP | Slot "Segera hadir" + persentil sederhana di hasil tryout |
| Pembahasan | Dua mode: **ujian** (pembahasan setelah selesai) & **belajar** (cek per soal, jawaban lalu terkunci). Timer tetap berjalan di keduanya |
| Pause | Jeda menghentikan timer. Jika tidak dilanjutkan dalam 24 jam → attempt berakhir otomatis & dinilai apa adanya. Simulasi CAT yang pernah dijeda **tidak dihitung ranking** (dikonfirmasi) |
| Paket diulang | Hanya setelah attempt sebelumnya selesai (server mengembalikan 409 + id attempt untuk dilanjutkan) |
| TKP | Bobot 1–5 per opsi; TWK/TIU 5/0 — semua parameter dari konfigurasi admin |
| Perangkat | Maks. 3. Login ke-4 **ditolak** dengan pesan; admin bisa reset perangkat |
| Harga | Rp10.000 / 365 hari via QRIS + fallback verifikasi manual (catatan wajib untuk audit) |
| Free | Bank soal gratis, paket terbatas, contoh pembahasan 5 soal pertama per attempt |

## Struktur

```
src/
├── app/            routing, layout peserta, panel demo
├── contracts/      tipe domain + DTO (acuan OpenAPI)
├── features/
│   ├── auth/       login, daftar, lupa password, guard
│   ├── dashboard/  ringkasan, progress, rekomendasi
│   ├── materials/  daftar & viewer materi
│   ├── practice/   latihan, tryout, dialog mulai
│   ├── exam/       mesin CAT: timer, jeda, autosave, offline, navigator
│   ├── results/    hasil & pembahasan
│   ├── payment/    premium & QRIS
│   ├── account/    akun, perangkat, riwayat, ranking
│   ├── landing/    landing & harga
│   └── admin/      panel admin (lazy-loaded)
├── mocks/          mock server, seed data, bank soal contoh, scoring engine
└── shared/         api client, hooks, UI kit, utilitas
```

## Kontrak API

Semua request membawa `X-Device-Id` dan `Authorization: Bearer <token>` (produksi: cookie httpOnly). Set `VITE_API_URL` untuk mengarahkan ke backend sungguhan; tanpa itu, mock server dipakai.

| Method | Endpoint | Catatan |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot-password` | 403 `DEVICE_LIMIT` saat perangkat ke-4 |
| GET/PATCH | `/me` | profil + status premium |
| GET/DELETE | `/me/devices`, `/me/devices/:id` | logout perangkat lain |
| GET | `/dashboard/summary` | statistik + rekomendasi berbasis aturan (dihitung server) |
| GET | `/materials?category=`, `/materials/:slug` | konten premium terkunci → hanya pratinjau |
| GET | `/packages?type=latihan\|tryout` | termasuk `inProgressAttemptId` |
| GET | `/scoring-config/active` | konfigurasi SKD aktif + ketersediaan soal |
| POST | `/attempts` | `source: package\|custom\|cat`, `mode: ujian\|belajar` |
| GET | `/attempts`, `/attempts/:id` | sesi ujian **tanpa kunci jawaban/bobot** |
| PUT | `/attempts/:id/answers` | autosave batch, idempoten |
| POST | `/attempts/:id/check` | mode belajar: buka pembahasan, kunci jawaban |
| POST | `/attempts/:id/pause`, `/resume`, `/submit` | waktu otoritatif di server |
| GET | `/attempts/:id/result`, `/attempts/:id/review` | review hanya setelah submit |
| POST/GET | `/payments`, `/payments/:id` | QRIS dinamis, dipolling 4 dtk |
| POST | `/payments/:id/proof` | fallback manual |
| POST | `/payments/:id/simulate-callback` | **khusus driver mock, non-produksi** — mengirim webhook bertanda tangan lewat jalur verifikasi yang sama |
| POST | `/webhooks/qris` | webhook gateway, diverifikasi signature HMAC (tanpa auth pengguna) |
| * | `/admin/stats`, `/admin/questions`, `/admin/materials`, `/admin/packages`, `/admin/users`, `/admin/transactions`, `/admin/configs`, `/admin/announcements` | role admin |

## Belum dikerjakan (sengaja ditunda)

- Payment gateway QRIS sungguhan (menunggu keputusan; sudah ada adapter), object storage + signed URL untuk materi PDF/gambar, email reset password via SMTP (saat ini driver `log`).
- TanStack Query, Zustand + IndexedDB, React Hook Form + Zod, MSW: prototipe memakai hook & penyimpanan ringan yang setara perilakunya; bisa ditukar per modul.
- Editor rich text (Tiptap + KaTeX) & unggah gambar soal.
- Ranking nasional & formasi (Fase 3), SKB, notifikasi terjadwal, import CSV.
- Bank soal hanya **contoh orisinal (45 soal tayang: 15 TWK, 15 TIU, 15 TKP + 2 draf)** dan wajib direview sebelum produksi.
