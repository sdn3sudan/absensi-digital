# Absensi Digital QR — Frontend HTML + Backend Node.js & SQLite

Aplikasi web **Absensi Digital** bergaya *dark cosmic glassmorphism* dengan 8 modul terintegrasi (**Dashboard**, **Data Sekolah**, **Data Siswa**, **Rekap**, **Cetak Kartu**, **Scan Absen**, **Reset**, dan **Pengaturan**).

Dirancang dengan **Arsitektur Dual-Mode**:
- **Mode Fullstack (Node.js + SQLite)**: Ketika dijalankan melalui `node src/server.js` (lokal atau server cloud seperti Render/Railway/VPS), seluruh data tersimpan persisten di SQLite (`data/absensi.db`) melalui REST API.
- **Mode Statis HTML (GitHub Pages)**: Ketika dipublikasikan ke **GitHub Pages**, frontend HTML (`public/index.html`) otomatis mendeteksi ketiadaan backend `/api/health` dan beralih mulus ke **Virtual Backend Engine (`localStorage`)** + generator QR SVG browser + scanner kamera `jsQR` — sehingga seluruh 8 menu tetap berfungsi 100% interaktif!
- **Mode Hybrid (GitHub Pages + Server Terpisah)**: Anda dapat menghubungkan frontend GitHub Pages ke server backend Node.js Anda melalui **Pengaturan → Koneksi Backend API** (atau parameter `?api=https://url-backend-anda`).

---

## Struktur Proyek

```text
absensi-digital/
├── public/                     # Frontend HTML/CSS/JS siap publish ke GitHub Pages
│   ├── index.html
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js              # Router SPA, animasi latar & topbar
│   │   ├── api.js              # Dual-mode adapter (REST API / LocalStorage)
│   │   ├── localBackend.js     # Mesin persistensi browser untuk mode statis
│   │   ├── components/charts.js
│   │   └── views/              # 8 modul menu aplikasi
│   └── vendor/                 # jsQR & QRCode browser bundle (tanpa CDN)
├── src/                        # Backend Node.js + SQLite
│   ├── server.js               # HTTP server + static server
│   ├── db/database.js          # Skema SQLite & seed demo
│   ├── services/attendanceService.js
│   └── routes/api.js           # REST API + CORS + QR SVG
├── tests/api.test.js           # Suite uji integrasi (node --test)
├── docs/ARCHITECTURE.md        # Dokumentasi arsitektur teknis lengkap
└── .github/workflows/          # Otomasi deploy GitHub Pages & CI test
```

---

## Cara Publish ke GitHub & GitHub Pages

1. Buat repository baru di GitHub (misal `absensi-digital`).
2. Jalankan perintah berikut di dalam folder proyek ini:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Aplikasi Absensi Digital Frontend & Backend"
   git branch -M main
   git remote add origin https://github.com/USERNAME/absensi-digital.git
   git push -u origin main
   ```
3. Buka repository Anda di GitHub → **Settings** → **Pages**.
4. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
5. Workflow `.github/workflows/pages.yml` akan otomatis mempublikasikan folder `public/` ke `https://USERNAME.github.io/absensi-digital/`.

---

## Cara Publish ke Netlify

Konfigurasi [netlify.toml](netlify.toml) sudah disiapkan (`publish = "public"`):
1. **Drag & Drop Cepat**: Buka `https://app.netlify.com/drop`, lalu tarik folder `public/` ke halaman tersebut.
2. **Otomatis via GitHub**: Masuk ke Netlify → **Add new site → Import an existing project** → pilih repo GitHub Anda → Netlify otomatis membaca `netlify.toml` dan men-deploy folder `public/`.
3. **Mode Hybrid**: Jika ingin memakai database terpusat, deploy backend `node src/server.js` ke Render/Railway/VPS, lalu masukkan URL server pada menu **Pengaturan → Koneksi Backend API** di situs Netlify Anda.

---

## Cara Menjalankan Backend Node.js + SQLite

### Di Komputer Lokal (Windows / Linux / macOS)
Pastikan Node.js v22.5+ / v24+ / v26 terpasang:
```bash
npm install
node src/server.js
```
Buka `http://localhost:3400` di browser (atau klik dua kali `start.bat` di Windows).

### Menjalankan Tes
```bash
npm test
```

### Deploy Backend ke Cloud (Opsional)
Anda dapat men-deploy repository yang sama ke **Render**, **Railway**, **Fly.io**, atau **VPS**:
- **Build Command**: `npm install`
- **Start Command**: `node src/server.js`
- API sudah dilengkapi header CORS (`Access-Control-Allow-Origin: *`) sehingga bisa langsung dihubungkan dari frontend GitHub Pages Anda melalui menu **Pengaturan → Koneksi Backend API**.

---

## Dokumentasi Arsitektur
Lihat dokumentasi teknis lengkap pada [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
