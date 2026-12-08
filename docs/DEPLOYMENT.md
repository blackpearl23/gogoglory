# Panduan Deploy GoGoGlory ke Production

Panduan ini membawa GoGoGlory dari laptop sampai bisa dibuka publik di `https://gogoglory.id`, lengkap dengan pembayaran QRIS dan login Google. Ditulis untuk yang belum pernah deploy: setiap langkah menjelaskan **apa** yang dilakukan dan **kenapa**.

> Harga di dokumen ini adalah gambaran per Desember 2026 dan bisa berubah. Selalu cek halaman harga resmi sebelum membeli.

---

## Daftar isi

1. [Gambaran besar](#1-gambaran-besar)
2. [Analisis biaya: VPS, domain, dan hitungan untung-rugi](#2-analisis-biaya)
3. [Persiapan sebelum membeli apa pun](#3-persiapan)
4. [Beli domain](#4-beli-domain)
5. [Beli dan amankan VPS](#5-beli-dan-amankan-vps)
6. [Hubungkan domain ke VPS (DNS)](#6-hubungkan-domain-ke-vps-dns)
7. [Pasang software server](#7-pasang-software-server)
8. [Upload kode dan siapkan backend](#8-upload-kode-dan-siapkan-backend)
9. [Build frontend](#9-build-frontend)
10. [Nginx dan HTTPS](#10-nginx-dan-https)
11. [Job terjadwal (cron)](#11-job-terjadwal-cron)
12. [Email (lupa password)](#12-email)
13. [Login dengan Google](#13-login-dengan-google)
14. [Pembayaran QRIS](#14-pembayaran-qris)
15. [Monitoring, backup, dan keamanan](#15-monitoring-backup-keamanan)
16. [Checklist sebelum dibuka ke publik](#16-checklist-go-live)
17. [Cara update aplikasi setelah live](#17-cara-update)
18. [Kalau ada masalah](#18-troubleshooting)

---

## 1. Gambaran besar

Saat ini GoGoGlory berjalan di laptop Anda: frontend di `localhost:5174` dan backend Laravel di Docker port `8010`. Agar bisa dibuka siapa pun, aplikasi perlu berjalan di **komputer yang menyala 24 jam dan terhubung ke internet**, yaitu VPS, dengan **alamat yang mudah diingat**, yaitu domain.

```
 Peserta (HP/laptop)
        │  https://gogoglory.id
        ▼
 ┌─────────────── VPS (Ubuntu) ───────────────┐
 │  Nginx  ── file statis frontend (dist/)     │
 │    │                                         │
 │    └─ /api/* ──► PHP-FPM ──► Laravel         │
 │                         │                    │
 │                         └──► PostgreSQL      │
 │  Cron: schedule:run setiap menit             │
 └──────────────────────────────────────────────┘
        │                      ▲
        ▼                      │ webhook "sudah dibayar"
 Google (login)        Payment gateway QRIS
 Layanan email         (Midtrans/Xendit/dll.)
```

Pilihan desain yang dipakai panduan ini:

| Keputusan | Pilihan | Alasan |
|---|---|---|
| Satu domain atau dua? | **Satu domain.** Frontend di `/`, API di `/api` | Cukup satu sertifikat HTTPS dan tidak perlu pengaturan CORS. |
| Docker di server? | **Tidak.** Software dipasang langsung | `docker-compose.yml` di repo dibuat untuk pengembangan (`artisan serve`), bukan production. Instalasi langsung lebih mudah dipantau oleh pemula. |
| Database | **PostgreSQL di VPS yang sama** | Sama dengan yang dipakai saat pengembangan. Untuk 1.000 pengguna, satu server cukup. |

---

## 2. Analisis biaya

### 2.1 Seberapa berat 1.000 pengguna?

Untuk server, 1.000 pengguna terdaftar itu **kecil**. Yang perlu dihitung adalah *berapa orang yang aktif bersamaan*:

- Hari biasa: biasanya 5–10% pengguna aktif di jam ramai, yaitu sekitar **50–100 orang bersamaan**.
- Puncak (malam sebelum ujian, tryout serentak): anggap **200 orang bersamaan**.
- Saat ujian, setiap peserta menyimpan jawaban otomatis kira-kira tiap 2–5 detik. 200 orang menghasilkan sekitar **40–100 request/detik** yang ringan.

Kesimpulannya, VPS **2 vCPU + 2–4 GB RAM** sudah lebih dari cukup. Pilih 4 GB bila harganya tidak jauh beda, supaya ada ruang untuk PostgreSQL dan lonjakan trafik.

### 2.2 Rekomendasi spesifikasi VPS

| Komponen | Minimum | Disarankan |
|---|---|---|
| CPU | 1 vCPU | **2 vCPU** |
| RAM | 2 GB | **4 GB** |
| Disk | 30 GB SSD | **40–60 GB NVMe/SSD** |
| Sistem operasi | Ubuntu 24.04 LTS | Ubuntu 24.04 LTS |
| Lokasi | Singapura | **Jakarta (Indonesia)** |
| Bandwidth | 1 TB/bulan | 2 TB/bulan atau tanpa batas |

**Kenapa lokasi Jakarta?** Peserta ada di Indonesia, jadi server di Jakarta paling cepat diakses (ping sekitar 5–20 ms, Singapura sekitar 20–40 ms). Data peserta juga tetap di Indonesia, yang sejalan dengan semangat UU PDP.

### 2.3 Perbandingan penyedia VPS (gambaran harga)

| Penyedia | Lokasi | Kisaran harga 2 vCPU / 2–4 GB | Catatan |
|---|---|---|---|
| **IDCloudHost** | Jakarta | ±Rp100.000–270.000/bulan tergantung paket | Banyak tutorial berbahasa Indonesia, bayar pakai rupiah. Contoh di agregator harga: paket 4 GB ±Rp270.000/bulan. |
| **DomaiNesia** | Jakarta | ±Rp160.000/bulan (paket 2 GB) | Bisa beli domain dan VPS di satu tempat. |
| **Biznet Gio** | Jakarta | Cek daftar harga resmi | Infrastruktur datacenter besar di Indonesia. |
| Hetzner / DigitalOcean / Vultr | Singapura | ±US$5–24/bulan | Murah dan stabil, tetapi bayar dalam dolar dengan kartu kredit dan servernya di luar negeri. |

**Rekomendasi:** VPS **lokal di Jakarta, 2 vCPU / 4 GB**. Bila ada diskon bayar tahunan, ambil tahunan, karena biasanya hemat 10–20%. Kalau anggaran ketat di tahun pertama, mulai dari **2 vCPU / 2 GB** (±Rp100.000–160.000/bulan), lalu naikkan paket saat trafik bertambah. Naik paket di VPS biasanya cukup beberapa klik.

### 2.4 Domain

| Ekstensi | Kisaran harga | Catatan |
|---|---|---|
| **.id** | ±Rp210.000–300.000/tahun | Terkesan lokal dan cocok untuk produk Indonesia. Pendaftar perorangan biasanya diminta KTP WNI. |
| .com | ±Rp110.000–210.000/tahun | Paling umum. Hati-hati harga promo tahun pertama yang naik saat perpanjangan. |
| .my.id | ±Rp10.000–20.000/tahun | Sangat murah, tetapi kesannya kurang profesional untuk produk berbayar. |

**Rekomendasi:** `gogoglory.id`, karena dokumen legal dan konfigurasi Google di PRD sudah memakai domain ini. Selalu cek **harga perpanjangan**, bukan hanya harga tahun pertama.

### 2.5 Biaya lain

| Item | Biaya | Keterangan |
|---|---|---|
| Sertifikat HTTPS | **Gratis** | Let's Encrypt |
| Email transaksional (reset password) | **Gratis** di awal | Brevo (±300 email/hari gratis) atau Resend (±3.000 email/bulan gratis) |
| Google login | **Gratis** | Google Cloud Console, scope dasar |
| Monitoring uptime | **Gratis** | UptimeRobot atau Better Stack paket gratis |
| Pelacakan error (Sentry) | **Gratis** | Paket gratis cukup untuk skala ini |
| Backup offsite | Gratis–Rp20.000/bulan | Google Drive 15 GB gratis, atau Backblaze B2 |
| Biaya QRIS | Lihat bawah | Dipotong per transaksi |

**Biaya QRIS (MDR).** Kebijakan Bank Indonesia yang berlaku mulai 1 Oktober 2026:
- Transaksi sampai **Rp100.000** dikenai **MDR 0%** untuk usaha kecil, menengah, dan besar. Usaha mikro mendapat 0% sampai Rp500.000.
- Semua paket GoGoGlory (Rp9.900, Rp19.900, Rp49.900) masuk batas 0%.
- **Namun**, payment gateway bisa memungut **biaya layanan sendiri** di luar MDR. Tanyakan langsung ke gateway berapa potongan bersih per transaksi Rp9.900–Rp49.900.
- MDR ditanggung merchant dan **tidak boleh dibebankan ke pembeli**.

### 2.6 Hitungan untung-rugi (tahun pertama)

Paket (bisa diubah admin di menu **Paket Premium**):
- Free;
- **Kilat 1 Bulan Rp9.900**;
- **Fokus 3 Bulan Rp19.900**;
- **Juara 1 Tahun Rp49.900**.

Asumsi: 1.000 pengguna terdaftar. Dari pembeli: 20% Kilat, 55% Fokus, 25% Juara. Rata-rata ±Rp25.000 per pembeli.

| Skenario konversi ke premium | Pembeli | Pendapatan kotor/tahun |
|---|---|---|
| Pesimis 5% | 50 | ±Rp1.250.000 |
| Moderat 10% | 100 | ±Rp2.500.000 |
| Optimis 20% | 200 | ±Rp5.000.000 |

Sebagian pembeli Kilat dan Fokus akan membeli lagi menjelang ujian, sehingga angka nyata bisa lebih tinggi.

| Biaya tetap/tahun | Hemat | Disarankan |
|---|---|---|
| VPS | 12 × Rp100.000 = Rp1.200.000 | 12 × Rp250.000 = Rp3.000.000 |
| Domain .id | Rp250.000 | Rp250.000 |
| Email, monitoring, SSL, Google | Rp0 | Rp0 |
| **Total** | **±Rp1.450.000** | **±Rp3.250.000** |

**Titik impas:**
- Paket hemat butuh **±60 pembeli/tahun** (konversi ±6% dari 1.000 pengguna).
- Paket disarankan butuh **±130 pembeli/tahun** (konversi ±13%).

**Saran:**
1. Mulai dengan **VPS 2 vCPU / 2 GB lokal (±Rp100–160 ribu/bulan)**, lalu naik ke 4 GB saat rata-rata RAM terpakai di atas 75% atau ada tryout serentak besar.
2. Tonjolkan paket **Fokus 3 Bulan** (sudah diatur sebagai "Paling banyak dipilih"). Pakai **kalimat iklan** di menu Paket Premium untuk promo musiman, misalnya saat formasi CPNS diumumkan.
3. Jumlah pengguna tetap kunci utama. Di 3.000 pengguna dengan konversi 10%, pendapatan ±Rp7,5 juta per tahun, sedangkan biaya server hampir sama.

---

## 3. Persiapan

### 3.1 Dokumen dan akun yang perlu disiapkan

| Kebutuhan | Untuk apa |
|---|---|
| KTP | Domain .id, payment gateway |
| NPWP (disarankan) | Payment gateway, pencairan dana |
| **NIB** dari [oss.go.id](https://oss.go.id) (gratis, bisa perorangan/usaha mikro) | Banyak payment gateway memintanya. Juga dipakai untuk pendaftaran PSE. |
| Rekening bank atas nama yang sama | Tujuan pencairan hasil penjualan |
| Email khusus usaha, mis. `gogoglory.admin@gmail.com` | Login ke semua layanan (VPS, domain, Google Cloud, gateway) |
| Akun GitHub | Menyimpan kode secara privat dan mengirimnya ke server |
| Password manager (Bitwarden gratis) | Menyimpan puluhan password dan kunci rahasia dengan aman |

> **Pendaftaran PSE (Penyelenggara Sistem Elektronik) Lingkup Privat.** Aplikasi yang menerima data pengguna dan pembayaran di Indonesia wajib terdaftar sebagai PSE lewat OSS. Prosesnya online dan biasanya dilakukan setelah punya NIB. Cek syarat terbaru di OSS atau Komdigi.

### 3.2 Pekerjaan kode yang harus selesai sebelum go-live

| No | Pekerjaan | Status |
|---|---|---|
| 1 | Driver payment gateway sungguhan (Midtrans/Xendit/dll.) | **Belum.** Backend baru punya driver `mock`. Saya bisa membuatnya setelah Anda memilih gateway (lihat bagian 14). |
| 2 | Simpan kode di Git (GitHub privat) | **Belum.** Folder proyek belum berupa repo Git. |
| 3 | Konten soal minimal 110 untuk Simulasi CAT | Pekerjaan konten (impor CSV sudah tersedia). |
| 4 | Dokumen legal ditinjau orang yang paham hukum | Draf sudah ada di menu admin Dokumen legal. |

Langkah membuat repo Git (sekali saja, di laptop):

```bash
cd d:/gogoglory
git init
git add .
git commit -m "Versi awal GoGoGlory"
# Buat repo PRIVATE kosong di github.com (mis. gogoglory), lalu:
git remote add origin https://github.com/<username-anda>/gogoglory.git
git branch -M main
git push -u origin main
```

Pastikan file rahasia tidak ikut terunggah. `backend/.env` seharusnya sudah ada di `.gitignore` Laravel. Periksa dengan `git status` sebelum commit.

---

## 4. Beli domain

1. Buka registrar, misalnya DomaiNesia, IDCloudHost, Niagahoster/Hostinger, atau registrar resmi PANDI lainnya.
2. Cari `gogoglory.id`. Kalau sudah dipakai orang, pilih alternatif seperti `gogoglory.com` atau `gogoglory.co.id` (.co.id butuh dokumen badan usaha).
3. Beli untuk **1–2 tahun**. Aktifkan **auto-renew** agar domain tidak hangus.
4. Untuk .id, unggah KTP bila diminta. Verifikasi biasanya selesai 1–2 hari kerja.
5. Setelah aktif, buka menu **DNS Management / Kelola DNS** di panel registrar. Menu ini dipakai di bagian 6.

---

## 5. Beli dan amankan VPS

### 5.1 Membeli

1. Pilih paket sesuai bagian 2 (lokasi Jakarta, **Ubuntu 24.04 LTS**).
2. Saat diminta metode login, pilih **SSH key** bila tersedia. Kalau belum punya, buat dulu di laptop:
   ```bash
   # Jalankan di Git Bash (Windows) atau Terminal (Mac/Linux)
   ssh-keygen -t ed25519 -C "gogoglory-admin"
   # Tekan Enter untuk lokasi default, isi passphrase.
   cat ~/.ssh/id_ed25519.pub   # salin isinya ke kolom "SSH key" di panel VPS
   ```
   Kalau penyedia hanya memberi password root, tidak apa-apa. Nanti diganti ke SSH key di langkah 5.2.
3. Catat **alamat IP publik** VPS, misalnya `103.xx.xx.xx`.

### 5.2 Login pertama dan mengamankan server

Semua perintah di bawah dijalankan **di server** setelah login.

```bash
# Dari laptop:
ssh root@103.xx.xx.xx

# 1) Perbarui sistem
apt update && apt upgrade -y

# 2) Atur zona waktu ke WIB
timedatectl set-timezone Asia/Jakarta

# 3) Buat user biasa (jangan bekerja sebagai root sehari-hari)
adduser deploy
usermod -aG sudo deploy

# 4) Salin SSH key ke user baru
mkdir -p /home/deploy/.ssh
cp ~/.ssh/authorized_keys /home/deploy/.ssh/ 2>/dev/null || true
chown -R deploy:deploy /home/deploy/.ssh && chmod 700 /home/deploy/.ssh
```

Kalau tadi memakai password root dan belum memasang SSH key, kirim key dari **laptop**:

```bash
ssh-copy-id deploy@103.xx.xx.xx
```

Lalu, masih di server:

```bash
# 5) Firewall: hanya SSH, HTTP, HTTPS
ufw allow OpenSSH
ufw allow 'Nginx Full' 2>/dev/null || (ufw allow 80 && ufw allow 443)
ufw enable

# 6) Larang login root & login dengan password
#    PASTIKAN dulu `ssh deploy@IP` dari laptop berhasil, baru jalankan ini:
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/; s/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl restart ssh

# 7) Blokir otomatis percobaan login berulang & update keamanan otomatis
apt install -y fail2ban unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades   # pilih "Yes"

# 8) Swap 2 GB (penting untuk VPS RAM kecil, mencegah crash saat build)
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Mulai sekarang, login dengan `ssh deploy@103.xx.xx.xx` dan pakai `sudo` untuk perintah admin.

---

## 6. Hubungkan domain ke VPS (DNS)

Di panel DNS registrar, buat record berikut:

| Tipe | Nama/Host | Nilai | TTL |
|---|---|---|---|
| A | `@` | `103.xx.xx.xx` (IP VPS) | 3600 |
| A | `www` | `103.xx.xx.xx` | 3600 |

Perubahan DNS butuh beberapa menit hingga beberapa jam. Cek dari laptop:

```bash
ping gogoglory.id
# Bila yang muncul IP VPS Anda, DNS sudah benar.
```

Record DNS untuk email (SPF/DKIM) ditambahkan di bagian 12.

---

## 7. Pasang software server

```bash
# PHP 8.4 + ekstensi yang dibutuhkan Laravel
sudo apt install -y software-properties-common
sudo add-apt-repository -y ppa:ondrej/php
sudo apt update
sudo apt install -y php8.4-fpm php8.4-cli php8.4-pgsql php8.4-mbstring php8.4-xml \
  php8.4-curl php8.4-zip php8.4-bcmath php8.4-intl php8.4-gd php8.4-opcache unzip git

# Composer (pengelola paket PHP)
curl -sS https://getcomposer.org/installer | php
sudo mv composer.phar /usr/local/bin/composer

# Nginx (web server) & PostgreSQL (database)
sudo apt install -y nginx postgresql

# Node.js 22 (untuk build frontend)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Certbot (HTTPS gratis dari Let's Encrypt)
sudo apt install -y certbot python3-certbot-nginx
```

Buat database dan user database. Ganti `PASSWORD_KUAT` dengan password acak yang panjang dan simpan di password manager:

```bash
sudo -u postgres psql -c "CREATE USER gogoglory WITH PASSWORD 'PASSWORD_KUAT';"
sudo -u postgres psql -c "CREATE DATABASE gogoglory OWNER gogoglory;"
```

---

## 8. Upload kode dan siapkan backend

```bash
# Folder aplikasi
sudo mkdir -p /var/www/gogoglory && sudo chown deploy:www-data /var/www/gogoglory
cd /var/www/gogoglory

# Ambil kode dari GitHub privat. GitHub akan meminta login: pakai Personal Access Token
# (github.com → Settings → Developer settings → Tokens) atau "Deploy key" khusus server.
git clone https://github.com/<username-anda>/gogoglory.git .

# Pasang paket PHP untuk production (tanpa paket pengembangan)
cd backend
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
```

Edit `backend/.env` dengan `nano .env`. Nilai yang **wajib** diubah:

```dotenv
APP_NAME=GoGoGlory
APP_ENV=production
APP_DEBUG=false                 # WAJIB false: kalau true, detail error & rahasia bisa terlihat publik
APP_URL=https://gogoglory.id
FRONTEND_URL=https://gogoglory.id
APP_LOCALE=id

LOG_CHANNEL=daily
LOG_LEVEL=warning

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1               # bukan "db" seperti di Docker
DB_PORT=5432
DB_DATABASE=gogoglory
DB_USERNAME=gogoglory
DB_PASSWORD=PASSWORD_KUAT

SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=database
FILESYSTEM_DISK=local

# Email: isi di bagian 12
MAIL_MAILER=smtp
MAIL_FROM_ADDRESS="noreply@gogoglory.id"
MAIL_FROM_NAME="GoGoGlory"

# Aturan bisnis
GGG_TIMEZONE=Asia/Jakarta
# Harga & durasi paket diatur di menu admin "Paket Premium".
# GGG_PREMIUM_DAYS hanya untuk grant premium manual oleh admin.
GGG_PREMIUM_DAYS=365
# Simulasi callback pembayaran HARUS mati di production
GGG_PAYMENT_ALLOW_SIMULATION=false
# Diisi di bagian 14 setelah driver gateway selesai
GGG_PAYMENT_DRIVER=mock
GGG_PAYMENT_WEBHOOK_SECRET=

# Diisi di bagian 13 & 15
GOOGLE_CLIENT_ID=
SENTRY_DSN=
SUPPORT_WHATSAPP=6281288312512
```

Lalu siapkan database dan izin folder:

```bash
php artisan migrate --force           # membuat semua tabel
php artisan db:seed --force           # konfigurasi skor, bank soal contoh, FAQ, dokumen legal
                                      # (DemoSeeder TIDAK jalan karena APP_ENV=production)
php artisan storage:link              # agar gambar dari menu Media bisa diakses publik
php artisan config:cache && php artisan route:cache && php artisan view:cache

sudo chown -R deploy:www-data storage bootstrap/cache
sudo chmod -R 775 storage bootstrap/cache
```

Buat **akun admin pertama**. Seeder demo tidak jalan di production, jadi buat lewat tinker:

```bash
php artisan tinker --execute '
$u = new App\Models\User(["name" => "Admin GoGoGlory", "email" => "EMAIL_ADMIN_ANDA", "password" => "PASSWORD_ADMIN_KUAT"]);
$u->forceFill(["role" => "admin"]); $u->acceptCurrentLegal(); $u->save(); echo "admin dibuat";'
```

---

## 9. Build frontend

Alamat API ditanam saat build, jadi buat file `/var/www/gogoglory/.env.production`:

```dotenv
VITE_API_URL=https://gogoglory.id/api/v1
VITE_GOOGLE_CLIENT_ID=          # diisi di bagian 13
VITE_SENTRY_DSN=                # diisi di bagian 15
VITE_RELEASE=1.0.0
```

> **Jangan** mengisi `VITE_ENABLE_MOCK` atau `VITE_ENABLE_DEMO` di production. Tanpa keduanya, Panel Demo dan data tiruan tidak ikut terbawa.

```bash
cd /var/www/gogoglory
npm ci                       # pasang paket persis sesuai package-lock.json
npm run build:check          # build + cek ukuran JS awal < 200 KB
# Hasilnya ada di folder dist/
```

---

## 10. Nginx dan HTTPS

Nginx bertugas mengirim file frontend (`dist/`) untuk semua alamat, dan meneruskan alamat yang diawali `/api` ke Laravel.

Buat file konfigurasi dengan `sudo nano /etc/nginx/sites-available/gogoglory`:

```nginx
server {
    listen 80;
    server_name gogoglory.id www.gogoglory.id;

    root /var/www/gogoglory/dist;
    index index.html;
    client_max_body_size 5m;          # cukup untuk CSV 2 MB & bukti bayar

    # Header keamanan dasar
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Kompresi agar halaman cepat di HP
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    # API Laravel
    location /api/ {
        root /var/www/gogoglory/backend/public;
        try_files $uri /index.php?$query_string;
    }
    location = /index.php {
        root /var/www/gogoglory/backend/public;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/index.php;
        fastcgi_pass unix:/run/php/php8.4-fpm.sock;
    }

    # Gambar soal dari menu Media
    location /storage/ {
        alias /var/www/gogoglory/backend/storage/app/public/;
        expires 30d;
    }

    # File JS/CSS hasil build punya nama unik → boleh di-cache lama
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Semua halaman lain (React Router) → index.html
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Aktifkan dan pasang HTTPS:

```bash
sudo ln -s /etc/nginx/sites-available/gogoglory /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t                    # cek tidak ada salah ketik
sudo systemctl reload nginx

sudo certbot --nginx -d gogoglory.id -d www.gogoglory.id
# Isi email, setujui syarat, pilih "redirect" agar http otomatis ke https.
# Sertifikat diperpanjang otomatis.
```

Agar gambar Media memakai URL `https://`, pastikan `APP_URL=https://gogoglory.id` sudah di `.env`, lalu jalankan `php artisan config:cache`.

**Tes:** buka `https://gogoglory.id`, lalu `https://gogoglory.id/api/v1/health`. Yang kedua harus menampilkan `{"status":"ok","database":"ok"}`.

---

## 11. Job terjadwal (cron)

GoGoGlory butuh job berkala:
- **Setiap menit:** mengakhiri ujian yang waktunya habis dan menandai pembayaran kedaluwarsa.
- **Setiap hari pukul 02.00 WIB:**
  - statistik soal;
  - anonimisasi akun yang lewat masa tenggang;
  - membersihkan pratinjau impor dan data analitik lama.

```bash
crontab -e
# Tambahkan satu baris ini di paling bawah:
* * * * * cd /var/www/gogoglory/backend && php artisan schedule:run >> /dev/null 2>&1
```

Sekali saja setelah deploy pertama, isi Bank Kesalahan dari riwayat lama. Langkah ini berguna bila Anda memindahkan data dari server lain:

```bash
php artisan gogoglory:backfill-review-bank
```

---

## 12. Email

Email dipakai untuk **tautan reset password**. Tanpa email, peserta yang lupa password tidak bisa masuk.

1. Daftar di **Brevo** (paket gratis ±300 email/hari) atau **Resend** (±3.000 email/bulan gratis).
2. Tambahkan domain `gogoglory.id` di layanan tersebut. Layanan akan memberikan beberapa **record DNS** (SPF, DKIM, kadang DMARC).
3. Salin record itu ke panel DNS registrar. Isinya biasanya record TXT/CNAME seperti `v=spf1 include:... ~all`.
4. Tunggu status domain **Verified**.
5. Isi `backend/.env` dengan data SMTP dari layanan tersebut:
   ```dotenv
   MAIL_MAILER=smtp
   MAIL_HOST=smtp-relay.brevo.com      # contoh Brevo
   MAIL_PORT=587
   MAIL_USERNAME=...                   # dari dashboard layanan email
   MAIL_PASSWORD=...                   # SMTP key, BUKAN password login
   MAIL_SCHEME=tls
   MAIL_FROM_ADDRESS="noreply@gogoglory.id"
   ```
6. Jalankan `php artisan config:cache`, lalu coba fitur **Lupa password** dengan email Anda sendiri.

> Record SPF/DKIM membuat email tidak masuk folder spam. Jangan lewati langkah 3.

---

## 13. Login dengan Google

Kode sudah siap. Anda hanya perlu mendaftarkan aplikasi ke Google dan mengisi **Client ID**.

1. Buka [console.cloud.google.com](https://console.cloud.google.com) dan login dengan email usaha.
2. **Buat project** bernama `GoGoGlory`.
3. Menu **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - Nama aplikasi: `GoGoGlory`. Unggah logo dan isi email dukungan.
   - Authorized domain: `gogoglory.id`.
   - Tautan kebijakan privasi: `https://gogoglory.id/privasi`.
   - Tautan syarat layanan: `https://gogoglory.id/syarat`.
   - Scope: cukup `openid`, `email`, dan `profile` (default, tidak perlu tambah).
4. Menu **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JavaScript origins**:
     - `https://gogoglory.id`
     - `https://www.gogoglory.id`
     - `http://localhost:5174` (untuk tes di laptop)
   - Redirect URI tidak perlu diisi, karena aplikasi memakai tombol "Sign in with Google" berbasis popup.
5. Salin **Client ID** (bentuknya `xxxx.apps.googleusercontent.com`). Client ID **tidak rahasia**, jadi aman ditaruh di frontend. Isi di dua tempat:
   - `backend/.env` → `GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`, lalu `php artisan config:cache`.
   - `/var/www/gogoglory/.env.production` → `VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`, lalu `npm run build`.
6. Kembali ke **OAuth consent screen** dan tekan **Publish app** (dari *Testing* ke *In production*). Selama masih *Testing*, hanya email yang didaftarkan sebagai test user yang bisa login. Untuk scope dasar biasanya cukup verifikasi brand (nama, logo, domain) tanpa audit keamanan.

**Tes:** di halaman Masuk, tekan "Lanjutkan dengan Google". Akun baru akan dibuat. Akun yang sudah terdaftar dengan password tidak akan digabung otomatis; ini disengaja demi keamanan.

---

## 14. Pembayaran QRIS

### 14.1 Cara kerjanya

```
Peserta tekan "Bayar"
   → backend minta tagihan QRIS ke payment gateway
   → peserta scan QR di e-wallet / m-banking
   → gateway mengirim WEBHOOK ke https://gogoglory.id/api/v1/webhooks/qris
   → backend memeriksa tanda tangan webhook → status "Berhasil" → Premium aktif 365 hari
   → uang masuk saldo gateway → dicairkan ke rekening Anda
```

Uang **tidak** langsung masuk ke rekening. Uang ditampung gateway lalu dicairkan (settlement), biasanya H+1 sampai beberapa hari kerja tergantung gateway.

### 14.2 Memilih payment gateway

| Gateway | Kelebihan | Hal yang perlu dicek |
|---|---|---|
| **Midtrans** (GoTo) | Paling dikenal, dokumentasi lengkap, ada sandbox | Syarat akun perorangan dan biaya layanan di luar MDR |
| **Xendit** | API rapi, mendukung akun perorangan/usaha kecil | Biaya per transaksi QRIS terbaru |
| **Tripay / Duitku** | Populer untuk usaha kecil, proses daftar cepat | Waktu pencairan dan reputasi |

Untuk memilih, tanyakan ke tiap gateway:
1. Berapa potongan **bersih** untuk transaksi QRIS Rp9.900–Rp49.900? Untuk ≤Rp100.000, MDR BI 0% sejak Oktober 2026, tetapi gateway bisa memungut biaya layanan.
2. Apakah bisa daftar sebagai **perorangan/usaha mikro** dengan KTP + NIB?
3. Berapa lama **pencairan** dan apakah ada biaya per pencairan?
4. Apakah **QRIS dinamis** (nominal tercantum di QR) tersedia?

### 14.3 Langkah pendaftaran (umumnya sama di semua gateway)

1. Daftar akun merchant di situs gateway.
2. Unggah KTP, NPWP, NIB, dan rekening bank. Isi URL situs `https://gogoglory.id`.
   Gateway biasanya memeriksa bahwa situs punya **harga jelas, syarat & ketentuan, kebijakan refund, dan kontak**. Semua itu sudah ada di `/harga`, `/syarat`, `/privasi`, dan `/bantuan`.
3. Sambil menunggu verifikasi (beberapa hari kerja), pakai mode **Sandbox/Test** dan ambil **API key sandbox**.
4. **Kabari saya gateway yang dipilih.** Saya akan membuat driver gateway di `backend/app/Services/Payments/` dengan pola yang sama seperti `MockQrisGateway`. Driver itu mencakup:
   - pembuatan tagihan QRIS;
   - verifikasi tanda tangan webhook;
   - pemetaan status;
   - test.
5. Di dashboard gateway, isi **URL notifikasi/webhook**:
   `https://gogoglory.id/api/v1/webhooks/qris`
6. Isi `backend/.env` sesuai driver. Contoh, nama variabel menyesuaikan driver nanti:
   ```dotenv
   GGG_PAYMENT_DRIVER=midtrans
   GGG_PAYMENT_WEBHOOK_SECRET=...   # server key / callback token dari gateway — RAHASIA
   GGG_PAYMENT_ALLOW_SIMULATION=false
   ```
7. Uji di sandbox: bayar memakai simulator QRIS gateway dan pastikan akun berubah menjadi Premium.
8. Setelah akun merchant **disetujui**, ganti ke **API key production**, `php artisan config:cache`, lalu lakukan **satu transaksi sungguhan dengan paket termurah (Kilat Rp9.900)** dengan HP Anda sendiri.

> **Kunci rahasia gateway hanya boleh ada di `backend/.env` di server.** Jangan pernah dimasukkan ke frontend, chat, atau GitHub.

Selama gateway belum siap, peserta masih bisa membayar manual: unggah bukti transfer, lalu admin memverifikasi di menu **Transaksi**.

---

## 15. Monitoring, backup, keamanan

### 15.1 Uptime monitor (wajib, gratis)

1. Daftar di **UptimeRobot** atau **Better Stack**.
2. Tambahkan monitor HTTP(S) ke `https://gogoglory.id/api/v1/health`. Endpoint ini mengembalikan 200 bila sehat dan 503 bila database mati.
3. Interval 5 menit, dengan notifikasi ke email atau Telegram.

### 15.2 Pelacakan error (Sentry, gratis)

1. Daftar di [sentry.io](https://sentry.io) dan buat dua project: **React** untuk frontend dan **PHP/Laravel** untuk backend.
2. Salin **DSN** masing-masing:
   - `backend/.env` → `SENTRY_DSN=...`, lalu `php artisan config:cache`.
   - `.env.production` → `VITE_SENTRY_DSN=...`, lalu `npm run build`.
3. Aplikasi hanya mengirim **ID pengguna**. Email, nama, password, dan jawaban tidak dikirim.

### 15.3 Backup database (wajib)

Kehilangan data pembayaran dan riwayat peserta adalah skenario terburuk. Siapkan backup harian otomatis:

```bash
mkdir -p ~/backups
crontab -e
# Tambahkan (backup jam 01.30 WIB, simpan 14 hari terakhir):
30 1 * * * pg_dump -U gogoglory -h 127.0.0.1 gogoglory | gzip > ~/backups/gogoglory-$(date +\%F).sql.gz && find ~/backups -name '*.sql.gz' -mtime +14 -delete
```

Agar `pg_dump` tidak menanyakan password, buat file `~/.pgpass` lalu `chmod 600 ~/.pgpass`:

```
127.0.0.1:5432:gogoglory:gogoglory:PASSWORD_KUAT
```

**Salin juga backup ke luar server.** Kalau VPS rusak, backup di dalamnya ikut hilang. Cara termudah adalah `rclone` ke Google Drive atau Backblaze B2. Aktifkan juga fitur **snapshot/backup VPS** di panel penyedia bila tersedia; biasanya berbayar murah.

**Uji pemulihan sebulan sekali:** pulihkan satu file backup ke database percobaan dan pastikan bisa dibuka.

### 15.4 Ringkasan keamanan

| Sudah ditangani kode | Anda pastikan di server |
|---|---|
| Password di-hash, batas percobaan login, batas 3 perangkat | `APP_DEBUG=false` |
| Webhook diverifikasi tanda tangan | `GGG_PAYMENT_ALLOW_SIMULATION=false` |
| Panel Demo & mock tidak ikut build production | Firewall `ufw` aktif, login root & password SSH dimatikan |
| Token Google diverifikasi, tidak disimpan | `.env` tidak pernah masuk GitHub |
| Error tidak membocorkan data pribadi | Update keamanan otomatis aktif |

---

## 16. Checklist go-live

**Domain & server**
- [ ] `https://gogoglory.id` terbuka dengan gembok HTTPS. `http://` dan `www` otomatis diarahkan.
- [ ] `https://gogoglory.id/api/v1/health` menampilkan `ok`.
- [ ] `APP_ENV=production`, `APP_DEBUG=false`.
- [ ] Cron `schedule:run` terpasang. Cek: mulai ujian dengan durasi 1 menit, biarkan, lalu pastikan selesai otomatis.

**Akun & email**
- [ ] Daftar akun baru dengan checkbox persetujuan berhasil.
- [ ] Lupa password: email sampai di inbox (bukan spam) dan tautannya bekerja.
- [ ] Login Google berhasil di HP dan laptop.
- [ ] Akun admin bisa membuka `/admin`.

**Pembayaran**
- [ ] Satu transaksi QRIS sungguhan berhasil dan Premium aktif sesuai durasi paket.
- [ ] Harga, durasi, dan kalimat iklan di menu **Paket Premium** sudah final, dan Syarat & Ketentuan menyebut paket yang sama.
- [ ] Dana muncul di dashboard gateway.
- [ ] Bagian "Simulasi callback" tidak bisa dipakai di production.

**Konten & legal**
- [ ] Minimal 110 soal tryout direview dan tayang. Simulasi CAT tidak menampilkan "bank soal belum tersedia".
- [ ] Nomor WhatsApp di menu admin **Bantuan** benar.
- [ ] Dokumen Privasi & Syarat sudah ditinjau dan versinya benar.
- [ ] Pendaftaran PSE di OSS sudah diajukan.

**Operasional**
- [ ] Uptime monitor aktif dan notifikasi tes diterima.
- [ ] Backup harian berjalan (ada file baru di `~/backups`) dan salinan offsite tersedia.
- [ ] Sentry menerima error tes.

---

## 17. Cara update

Setiap kali ada perubahan kode baru:

```bash
# Di laptop: simpan & kirim perubahan
git add . && git commit -m "Deskripsi perubahan" && git push

# Di server:
ssh deploy@103.xx.xx.xx
cd /var/www/gogoglory
git pull

cd backend
php artisan down --retry=30                 # mode perawatan singkat
composer install --no-dev --optimize-autoloader
php artisan migrate --force                 # perubahan struktur database
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan up

cd .. && npm ci && npm run build:check      # frontend baru
sudo systemctl reload php8.4-fpm
```

**Waktu yang aman untuk update:** jangan saat jam ramai atau saat ada tryout berlangsung. Jawaban peserta tetap tersimpan di perangkat selama server sebentar tidak tersedia, tetapi lebih aman memilih jam sepi, misalnya pukul 05.00–06.00 WIB.

Saya juga bisa membuatkan skrip `deploy.sh` agar semua langkah di atas cukup satu perintah.

---

## 18. Troubleshooting

| Gejala | Kemungkinan penyebab | Cek |
|---|---|---|
| Halaman putih / "502 Bad Gateway" | PHP-FPM mati | `sudo systemctl status php8.4-fpm` |
| Halaman `/latihan` 404 saat di-refresh | Baris `try_files ... /index.html` di Nginx hilang | Periksa bagian 10 |
| Semua API "500" | Salah isi `.env` atau izin folder `storage` | `tail -50 backend/storage/logs/laravel-*.log` |
| Ujian tidak selesai otomatis saat waktu habis | Cron belum terpasang | `crontab -l` |
| Email reset tidak sampai | SMTP salah atau SPF/DKIM belum terverifikasi | Log Laravel & dashboard layanan email |
| Tombol Google tidak muncul | `VITE_GOOGLE_CLIENT_ID` kosong saat build, atau origin belum didaftarkan | Bagian 13 langkah 4–5, lalu build ulang |
| Bayar sukses tapi Premium tidak aktif | URL webhook salah atau secret tidak cocok | Dashboard gateway (riwayat webhook) & log Laravel |
| Server lambat saat tryout serentak | RAM/CPU penuh | Panel VPS. Naikkan paket ke 4 GB. |
| Perubahan `.env` tidak berpengaruh | Konfigurasi masih ter-cache | `php artisan config:cache` |

Log penting:
- Laravel: `backend/storage/logs/`.
- Durasi request API: `backend/storage/logs/performance-*.log`.
- Nginx: `/var/log/nginx/error.log`.

---

### Urutan kerja yang disarankan (ringkas)

1. **Minggu 1:**
   - urus NIB di OSS;
   - beli domain;
   - daftar payment gateway (verifikasi butuh waktu);
   - buat repo GitHub.
2. **Minggu 2:**
   - beli VPS;
   - bagian 5–11 (server, HTTPS, cron);
   - bagian 12 (email);
   - bagian 13 (Google).
3. **Minggu 3:**
   - saya buat driver gateway;
   - uji di sandbox;
   - isi konten soal;
   - tinjau dokumen legal.
4. **Minggu 4:**
   - ganti ke key production gateway;
   - jalankan checklist bagian 16;
   - **buka untuk publik**.

### Sumber harga & kebijakan yang dirujuk

- Kebijakan MDR QRIS Bank Indonesia: [bi.go.id — MDR QRIS](https://www.bi.go.id/id/publikasi/ruang-media/cerita-bi/Pages/mdr-QRIS.aspx), [Antara — BI perluas MDR QRIS 0%](https://www.antaranews.com/berita/5697901/bi-perluas-kebijakan-mdr-qris-0-persen-untuk-pelaku-umkm), [Katadata — MDR 0% mulai Oktober 2026](https://katadata.co.id/foto/6a882ffd488a8/foto-bi-perluas-mdr-qris-0-mulai-oktober-2026), [Bisnis.com — Rp500.000 untuk usaha mikro](https://ekonomi.bisnis.com/read/20241016/9/1808129/mulai-1-desember-2024-transaksi-qris-maksimal-rp500000-bebas-biaya-di-pedagang-kecil), [CNBC Indonesia — penjelasan BI](https://www.cnbcindonesia.com/market/20260113082606-17-701822/pakai-qris-ada-biaya-admin-ini-penjelasan-bi)
- Biaya QRIS Midtrans (dokumen lama, cek ulang): [docs.midtrans.com](https://docs.midtrans.com/docs/what-is-the-applicable-transaction-fee-for-qris)
- Harga VPS: [Biznet Gio pricelist](https://biznetgio.com/pricelist), [IDCloudHost (via whtop)](https://www.whtop.com/id/plans/idcloudhost.com/105667), [DomaiNesia Cloud VPS (via whtop)](https://www.whtop.com/id/plans/domainesia.com/148844)
- Harga domain: [Hostinger — domain .id](https://www.hostinger.com/id/tld/domain-id), [Hostinger — harga domain 2026](https://www.hostinger.com/id/tutorial/berapa-harga-domain/)
