# Arsitektur Teknis: Aplikasi Web Absensi Digital (`absensi-digital`)

Dokumen ini merupakan referensi teknis menyeluruh (*definitive technical manual*) untuk sistem **Absensi Digital Berbasis QR Code**. Disusun menggunakan pendekatan **docs-architect** berdasarkan analisis langsung terhadap kode sumber aktual.

---

## Daftar Isi

1. [Ringkasan Eksekutif](#1-ringkasan-eksekutif)
2. [Ikhtisar Arsitektur Sistem](#2-ikhtisar-arsitektur-sistem)
3. [Keputusan Desain & Rasional (*Design Decisions*)](#3-keputusan-desain--rasional)
4. [Bedah Komponen Inti (*Core Components*)](#4-bedah-komponen-inti)
5. [Model Data & Skema SQLite](#5-model-data--skema-sqlite)
6. [Titik Integrasi & Spesifikasi REST API](#6-titik-integrasi--spesifikasi-rest-api)
7. [Arsitektur Deployment & Operasional](#7-arsitektur-deployment--operasional)
8. [Karakteristik Performa & Optimasi](#8-karakteristik-performa--optimasi)
9. [Model Keamanan & Integritas Data](#9-model-keamanan--integritas-data)
10. [Lampiran: Glosarium, Kode Error & Panduan Troubleshooting](#10-lampiran)

---

## 1. Ringkasan Eksekutif

**Absensi Digital** adalah aplikasi web presensi siswa sekolah berbasis QR Code dengan antarmuka *Single Page Application* (SPA) bergaya *futuristic dark cosmic glassmorphism*. Sistem dirancang agar dapat berjalan mandiri di mesin lokal atau server sekolah Windows/Linux menggunakan **Node.js v26** dengan database tersemat **SQLite (`node:sqlite`)** tanpa memerlukan DBMS eksternal, bundler frontend, atau dependensi CDN saat runtime.

### Kapabilitas Utama (8 Modul Terintegrasi)
| No | Menu | Fungsi Utama | Modul Sumber |
|---|---|---|---|
| 1 | **Dashboard** | KPI real-time, 3 ring gauge, grafik tren spline, deteksi anomali, insight pintar | `public/js/views/dashboard.js:11` |
| 2 | **Data Sekolah** | Profil resmi sekolah, NPSN, kepala sekolah, upload logo Base64 | `public/js/views/school.js:3` |
| 3 | **Data Siswa** | CRUD siswa, regenerasi token QR, import massal CSV, preview QR | `public/js/views/students.js:5` |
| 4 | **Rekap** | Filter rentang tanggal/kelas/status, input manual, ekspor CSV, cetak A4 | `public/js/views/rekap.js:11` |
| 5 | **Cetak Kartu** | Kartu Pelajar Digital QR (tema *Cosmic* & *Official*), cetak massal A4 | `public/js/views/cards.js:47` |
| 6 | **Scan Absen** | Pemindai Kamera (`BarcodeDetector` + `jsQR`), scanner USB, simulasi tap cepat | `public/js/views/scan.js:5` |
| 7 | **Reset** | Pembersihan data terproteksi (4 scope) dengan konfirmasi `"RESET"` & audit | `public/js/views/reset.js:30` |
| 8 | **Pengaturan** | Jam masuk, toleransi keterlambatan, cooldown scan, backup/restore JSON | `public/js/views/settings.js:3` |

---

## 2. Ikhtisar Arsitektur Sistem

Aplikasi mengikuti pola **Layered Monolith** dengan pemisahan tanggung jawab yang tegas antara lapisan transport HTTP, layanan domain, persistensi SQLite, dan antarmuka SPA berbasis ES Modules native.

```mermaid
flowchart LR
    subgraph Browser["Client Browser (SPA ES Modules)"]
        UI["8 Views + SVG Charts<br/>(public/js/views/*)"]
        Cam["Kamera QR<br/>(BarcodeDetector / jsQR)"]
        Audio["Web Audio API<br/>(Chime Feedback)"]
        Print["Print Root<br/>(@media print A4)"]
        ApiClient["API Client<br/>(public/js/api.js)"]
        UI --> ApiClient
        Cam --> UI
        UI --> Audio
        UI --> Print
    end

    subgraph NodeServer["Node.js v26 Runtime (src/server.js)"]
        Static["Static File Server<br/>(public/* + Path Guard)"]
        Router["REST API Router<br/>(src/routes/api.js)"]
        QRGen["SVG QR Generator<br/>(qrcode package)"]
        Service["Domain Service<br/>(AttendanceService)"]
        SQLite[("SQLite WAL<br/>data/absensi.db")]

        Router --> Service
        Router --> QRGen
        Service --> SQLite
    end

    ApiClient -- "HTTP JSON / CSV / SVG" --> Router
    Browser -- "GET / , /css/* , /js/* , /vendor/*" --> Static
```

### Alur Pemindaian Kehadiran (*Scan Absen Sequence*)

```mermaid
sequenceDiagram
    participant U as Siswa / Operator
    participant S as scan.js (Browser)
    participant R as api.js (/api/attendance/scan)
    participant A as AttendanceService.scanAttendance
    participant DB as SQLite (students, attendance_logs)

    U->>S: Arahkan Kartu QR ke Kamera / Scanner USB
    S->>R: POST /api/attendance/scan { code, mode, method }
    R->>A: scanAttendance(payload)
    A->>DB: SELECT * FROM students WHERE qr_token=? OR nisn=? OR nis=?
    alt Siswa tidak ditemukan / nonaktif
        A-->>R: throw HttpError(404 / 403)
        R-->>S: 404/403 { ok: false, error }
        S-->>U: Nada error + Panel "Scan Ditolak"
    else Belum absen hari ini
        A->>A: Bandingkan waktu vs (jam_masuk + toleransi_menit)
        A->>DB: INSERT attendance_logs (status: Hadir / Terlambat)
        A-->>R: { action: "check_in", student, log }
        R-->>S: 200 OK
        S-->>U: Nada sukses + Update feed real-time
    else Sudah absen masuk, belum pulang
        A->>A: Cek selisih waktu >= cooldown_menit
        A->>DB: UPDATE attendance_logs SET check_out_time = now
        A-->>R: { action: "check_out", student, log }
        R-->>S: 200 OK
        S-->>U: Konfirmasi Absen Pulang
    end
```

---

## 3. Keputusan Desain & Rasional

| Keputusan | Alternatif yang Ditolak | Rasional Teknis |
|---|---|---|
| **Built-in `node:sqlite` (`DatabaseSync`)** | `better-sqlite3`, `sqlite3`, JSON file flat | Node.js v26 menyertakan SQLite 3.54.1 secara native sehingga bebas kompilasi C++ (`node-gyp`), mendukung transaksi ACID (`BEGIN/COMMIT/ROLLBACK`), *foreign keys*, dan agregasi SQL cepat untuk Dashboard & Rekap. |
| **Zero-Build Native ES Modules di Frontend** | React + Vite + Webpack | Menghilangkan kompleksitas *build pipeline* di lingkungan sekolah Windows; semua view (`public/js/views/*.js`) dimuat langsung oleh browser modern dan mudah diaudit. |
| **Vendor Lokal + Server-side QR SVG (`/api/qr`)** | Memuat library dari CDN (`unpkg`, `jsdelivr`) | Sekolah sering beroperasi di jaringan lokal/offline. `jsQR.js` disalin ke `public/vendor/jsQR.js`, sedangkan QR kartu di-render server-side sebagai vektor SVG murni (`src/routes/api.js:81-98`) sehingga tajam saat dicetak pada ukuran apa pun. |
| **Custom SVG Charting Engine (`charts.js`)** | Chart.js / ApexCharts | Memungkinkan kontrol penuh atas efek *neon glow* (`feGaussianBlur`), kurva Bezier halus, serta ring gauge gradasi yang identik dengan desain referensi tanpa beban bundle eksternal. |
| **Isolasi Kontainer Cetak (`#printRoot`)** | Mencetak langsung DOM aplikasi | Mengganti visibilitas lewat `@media print` (`public/css/styles.css:730-776`) agar background gelap & sidebar tidak ikut tercetak, menghasilkan kartu A4 2-kolom dan tabel rekap bersih. |

---

## 4. Bedah Komponen Inti

### 4.1 Lapisan Server & Persistensi (`src/`)
- **`src/server.js:28-75` (`createAppServer`)**: Menginisialisasi SQLite melalui `createDatabase(dbPath)`, membuat instance `AttendanceService`, mendelegasikan route `/api/*` ke `handleApiRequest`, dan melayani aset statis dari `public/` lengkap dengan pencegahan *path traversal* (`src/server.js:43-46`) serta SPA fallback ke `index.html`.
- **`src/db/database.js:50-140` (`createDatabase`)**: Menyalakan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`, membuat 5 tabel (`school_profile`, `students`, `attendance_logs`, `settings`, `audit_logs`) beserta 3 indeks query, lalu memanggil `ensureDefaultSchoolAndSettings` dan `seedDemoData` (`src/db/database.js:190-279`) jika tabel siswa masih kosong.
- **`src/services/attendanceService.js:40-807` (`AttendanceService`)**: Pusat seluruh aturan bisnis:
  - `scanAttendance` (`attendanceService.js:340-443`): Mendukung token QR (`ABS-...`), payload JSON QR, maupun input langsung NIS/NISN; otomatis menentukan status `Hadir` vs `Terlambat` serta melindungi scan ganda dengan `cooldown_menit`.
  - `getDashboardData` (`attendanceService.js:572-700`): Menghitung KPI harian, rasio ring gauge, deret tren `N` hari, agregasi per kelas, deteksi anomali siswa (`alpha_count >= 2 OR late_count >= 2`), dan rekomendasi *Insight Pintar*.
  - `executeReset` (`attendanceService.js:780-806`): Mengunci 4 scope reset di balik verifikasi string `"RESET"` dan mencatat setiap tindakan ke `audit_logs`.
- **`src/routes/api.js:63-213` (`handleApiRequest`)**: Router REST API tanpa framework eksternal dengan pembatasan ukuran payload JSON maksimum **5 MB** (`readJsonBody` di `src/routes/api.js:12-42`) untuk mencegah *memory exhaustion* saat unggah logo atau restore JSON.

### 4.2 Lapisan Frontend (`public/js/`)
- **Router & App Shell (`public/js/app.js:11-251`)**:
  - Mendefinisikan peta `ROUTES` (`app.js:11-20`) untuk ke-8 menu dan mengelola *lifecycle cleanup* (`activeCleanup` di `app.js:88-91`) agar stream kamera pada `Scan Absen` otomatis dimatikan saat pengguna berpindah menu.
  - Menyediakan pencarian global (*live dropdown* ke `/api/students`), jam digital real-time, animasi gelombang kosmik HTML5 Canvas (`initCosmicWaves` di `app.js:196-229`), serta sistem modal & toast terpusat.
- **Klien API & Utilitas (`public/js/api.js`)**:
  - `esc()` untuk sanitasi HTML anti-XSS pada seluruh *template literal*.
  - `playScanTone()` memanfaatkan Web Audio API untuk menghasilkan nada sukses/peringatan secara sintetis tanpa file MP3 eksternal.
- **Mesin Grafik SVG (`public/js/components/charts.js`)**:
  - `renderSparkline`, `renderRingGauge`, `renderSplineTrendChart` (menggunakan interpolasi kubik Bezier `buildSmoothPath`), dan `renderClassBarChart`.
- **8 View Modul (`public/js/views/*.js`)**:
  - `dashboard.js` (`renderDashboardView:11`), `school.js` (`renderSchoolView:3`), `students.js` (`renderStudentsView:5`), `rekap.js` (`renderRekapView:11`), `cards.js` (`renderCardsView:47`), `scan.js` (`renderScanView:5`), `reset.js` (`renderResetView:30`), dan `settings.js` (`renderSettingsView:3`).

---

## 5. Model Data & Skema SQLite

```mermaid
erDiagram
    school_profile {
        INTEGER id PK "CHECK (id = 1)"
        TEXT name
        TEXT npsn
        TEXT jenjang
        TEXT academic_year
        TEXT semester
        TEXT logo_data
    }
    settings {
        INTEGER id PK "CHECK (id = 1)"
        TEXT jam_masuk
        INTEGER toleransi_menit
        TEXT jam_pulang
        INTEGER cooldown_menit
        INTEGER suara_scan
        INTEGER auto_focus_kiosk
        TEXT tema_kartu
        TEXT operator_name
    }
    students {
        INTEGER id PK
        TEXT nis UK
        TEXT nisn UK
        TEXT name
        TEXT class_name
        TEXT gender "L | P"
        TEXT qr_token UK
        TEXT status "aktif | nonaktif"
        TEXT photo_color
    }
    attendance_logs {
        INTEGER id PK
        INTEGER student_id FK "ON DELETE CASCADE"
        TEXT date "YYYY-MM-DD"
        TEXT check_in_time
        TEXT check_out_time
        TEXT status "Hadir | Terlambat | Izin | Sakit | Alpha"
        TEXT scan_method
        TEXT notes
    }
    audit_logs {
        INTEGER id PK
        TEXT action
        TEXT detail
        TEXT created_at
    }

    students ||--o{ attendance_logs : "memiliki log harian (UNIQUE student_id, date)"
```

### Aturan Konsistensi Skema
1. **Singleton Guard (`CHECK (id = 1)`)** pada `school_profile` dan `settings` menjamin tidak pernah ada duplikasi baris konfigurasi.
2. **Idempoten Harian (`UNIQUE(student_id, date)`)** pada `attendance_logs` menjamin seorang siswa hanya memiliki tepat satu baris status presensi per tanggal kalender, mencegah duplikasi absen masuk.
3. **Integritas Referensial (`ON DELETE CASCADE`)** otomatis membersihkan log absensi anak saat data siswa dihapus.

---

## 6. Titik Integrasi & Spesifikasi REST API

Seluruh respons JSON mengikuti amplop seragam `{ "ok": true, "data": ... }` atau `{ "ok": false, "error": "..." }`.

| Method & Endpoint | Deskripsi | Parameter / Body Utama |
|---|---|---|
| `GET /api/health` | Status kesehatan server | — |
| `GET /api/qr?text=...` | Menghasilkan gambar QR SVG | Query `text` (wajib), `dark`, `light` |
| `GET /api/dashboard?days=7` | Agregasi KPI, tren, anomali, feed | Query `days` (5–30) |
| `GET /api/school` | Ambil profil sekolah aktif | — |
| `PUT /api/school` | Perbarui profil & logo sekolah | JSON `name` (wajib), `npsn`, `logo_data`, dll. |
| `GET /api/students` | Daftar siswa + daftar kelas unik | Query `search`, `class_name`, `status` |
| `POST /api/students` | Tambah siswa baru | JSON `nis`, `nisn`, `name`, `class_name` |
| `PUT /api/students/:id` | Ubah data siswa / regenerasi QR | JSON field siswa + `regenerate_qr` |
| `DELETE /api/students/:id` | Hapus siswa | Param `:id` |
| `POST /api/students/import` | Import massal baris siswa | JSON `{ rows: [...] }` |
| `POST /api/attendance/scan` | Proses scan QR/NIS/NISN | JSON `code` (wajib), `mode` (`auto`/`in`/`out`), `method` |
| `POST /api/attendance/manual` | Input/ubah presensi manual | JSON `student_id`, `date`, `status`, `notes` |
| `GET /api/attendance/rekap` | Query log presensi + ringkasan | Query `date_from`, `date_to`, `class_name`, `status`, `search` |
| `GET /api/attendance/export` | Unduh CSV UTF-8 (dengan BOM Excel) | Query filter sama dengan rekap |
| `DELETE /api/attendance/:id` | Hapus log presensi tertentu | Param `:id` |
| `GET /api/settings` | Ambil pengaturan operasional | — |
| `PUT /api/settings` | Perbarui jadwal & preferensi kiosk | JSON `jam_masuk` (`HH:MM`), `toleransi_menit`, dll. |
| `GET /api/backup` | Unduh snapshot penuh database JSON | — |
| `POST /api/backup/restore` | Pulihkan database dari JSON | JSON snapshot backup |
| `GET /api/reset` | Ringkasan jumlah record & log audit | — |
| `POST /api/reset` | Eksekusi reset terproteksi | JSON `scope`, `confirmText: "RESET"` |

---

## 7. Arsitektur Deployment & Operasional

### Menjalankan Secara Lokal (Windows)
1. **Via Skrip Cepat**: Klik dua kali `start.bat` untuk membuka `http://localhost:3400` dan menjalankan server.
2. **Via Terminal**:
   ```powershell
   node src/server.js
   # Opsional ubah port:
   $env:PORT=4000; node src/server.js
   ```
3. **Menjalankan Suite Pengujian**:
   ```powershell
   npm.cmd test
   ```

### Persistensi & Lokasi File
- Database operasional tersimpan di `data/absensi.db` (bersama file `-wal` dan `-shm` saat server aktif).
- Untuk pencadangan rutin, gunakan menu **Pengaturan → Unduh Backup JSON** (`GET /api/backup`) yang mengekspor seluruh tabel dalam format portabel.

---

## 8. Karakteristik Performa & Optimasi

1. **SQLite WAL Mode (`src/db/database.js:58`)**: Mengaktifkan *Write-Ahead Logging* sehingga operasi baca Dashboard/Rekap tidak terblokir saat proses pemindaian menulis ke database.
2. **Indeks Terarah (`src/db/database.js:104-106`)**: Indeks pada `attendance_logs(date)`, `attendance_logs(student_id)`, dan `students(class_name)` menjaga query filter harian tetap $O(\log N)$.
3. **QR Caching (`src/routes/api.js:94`)**: Endpoint `/api/qr` mengirim header `Cache-Control: public, max-age=86400` sehingga render massal halaman **Cetak Kartu** tidak membebani CPU server secara berulang.
4. **Throttle Pemindai Kamera (`public/js/views/scan.js:235-239`)**: `scan.js` menerapkan jendela dedup **3,5 detik** untuk kode QR yang sama agar kamera 30/60 FPS tidak membanjiri API dengan request duplikat saat kartu masih berada di depan lensa.
5. **Hardware-Accelerated BarcodeDetector**: Jika browser mendukung `window.BarcodeDetector`, deteksi QR dilakukan secara native oleh mesin browser sebelum jatuh ke fallback perangkat lunak `jsQR`.

---

## 9. Model Keamanan & Integritas Data

- **Pencegahan XSS (*Cross-Site Scripting*)**: Seluruh data pengguna yang dirender ke DOM melewati fungsi `esc()` (`public/js/api.js:6-14`) yang meng-escape karakter `& < > " '`.
- **Pencegahan Path Traversal**: Server file statis menormalkan path (`src/server.js:43-46`) dan memverifikasi bahwa target file tetap berada di dalam `PUBLIC_DIR`, disertai header `X-Content-Type-Options: nosniff`.
- **Perlindungan Payload DoS**: `readJsonBody` (`src/routes/api.js:12-42`) memutus koneksi dengan status `413` jika payload melebihi 5 MB.
- **Proteksi Operasi Destruktif**: Endpoint `POST /api/reset` menolak permintaan tanpa frasa konfirmasi `"RESET"` (`src/services/attendanceService.js:781-783`), dan setiap perubahan kritikal dicatat pada tabel `audit_logs`.
- **Catatan Batasan**: Aplikasi ini dirancang sebagai sistem jaringan lokal/kiosk sekolah tanpa autentikasi multi-user/RBAC bawaan; untuk ekspos ke internet publik, disarankan menempatkan *reverse proxy* HTTPS (Nginx/Caddy) dengan autentikasi atau pembatasan IP.

---

## 10. Lampiran

### A. Glosarium
- **NIS / NISN**: Nomor Induk Sekolah / Nomor Induk Siswa Nasional (unik per siswa).
- **QR Token (`ABS-<NISN>-<HEX>`)**: Token identitas pada kartu pelajar yang dipindai saat absensi.
- **Cooldown Scan**: Jeda minimum (menit) antara scan masuk dan scan pulang pada hari yang sama untuk mencegah *double-tap* tidak disengaja.
- **WAL**: *Write-Ahead Logging*, mode jurnal SQLite untuk konkurensi baca/tulis tinggi.

### B. Panduan Troubleshooting
| Gejala | Penyebab Umum | Solusi |
|---|---|---|
| Kamera tidak mau terbuka di **Scan Absen** | Akses bukan lewat `localhost` / HTTPS, atau izin kamera ditolak browser | Buka aplikasi melalui `http://localhost:3400` atau aktifkan HTTPS, lalu izinkan akses kamera pada ikon gembok browser. |
| Scanner USB tidak otomatis masuk ke input | Fokus kursor berada di luar kolom input | Aktifkan opsi **Mode Kiosk Auto-Focus** di menu **Pengaturan**, atau klik sekali pada kolom input manual. |
| Pesan *"Tunggu X menit untuk scan pulang"* | Kartu dipindai ulang terlalu cepat setelah scan masuk | Perilaku normal pengaman `cooldown_menit`; ubah ke `0` di **Pengaturan** jika ingin uji masuk-pulang instan. |
| Data demo terhapus atau berantakan | Uji coba CRUD / hapus massal | Buka menu **Reset → Reset Pabrik & Muat Data Demo**, ketik `RESET`, lalu jalankan. |

### C. Jalur Pembacaan (*Reading Paths*)
- **Developer Baru**: Mulai dari bagian [2](#2-ikhtisar-arsitektur-sistem) → [4](#4-bedah-komponen-inti) → jalankan `npm.cmd test` (`tests/api.test.js`).
- **Arsitek Sistem**: Fokus pada bagian [3](#3-keputusan-desain--rasional), [5](#5-model-data--skema-sqlite), [8](#8-karakteristik-performa--optimasi), dan [9](#9-model-keamanan--integritas-data).
- **Operator Sekolah**: Fokus pada bagian [1](#1-ringkasan-eksekutif), [7](#7-arsitektur-deployment--operasional), dan [10.B](#b-panduan-troubleshooting).
