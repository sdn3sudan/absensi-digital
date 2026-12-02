import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

/**
 * Format a Date object as YYYY-MM-DD in local time.
 * @param {Date} [date]
 * @returns {string}
 */
export function toLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format a Date object as HH:MM:SS in local time.
 * @param {Date} [date]
 * @returns {string}
 */
export function toLocalTimeString(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Generate a stable QR token for a student based on NISN and random entropy.
 * @param {string} nisn
 * @returns {string}
 */
export function generateQrToken(nisn) {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ABS-${nisn}-${suffix}`;
}

const AVATAR_COLORS = [
  '#4f46e5', '#7c3aed', '#06b6d4', '#ec4899',
  '#3b82f6', '#8b5cf6', '#14b8a6', '#6366f1'
];

/**
 * Initialize SQLite database, create tables, and seed default data if empty.
 * @param {string} dbPath - File path or ':memory:'
 * @returns {DatabaseSync}
 */
export function createDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS school_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      npsn TEXT NOT NULL DEFAULT '',
      jenjang TEXT NOT NULL DEFAULT 'SMA',
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      principal_name TEXT NOT NULL DEFAULT '',
      principal_nip TEXT NOT NULL DEFAULT '',
      academic_year TEXT NOT NULL DEFAULT '2026/2027',
      semester TEXT NOT NULL DEFAULT 'Ganjil',
      logo_data TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nis TEXT UNIQUE NOT NULL,
      nisn TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('L', 'P')) DEFAULT 'L',
      parent_phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      qr_token TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('aktif', 'nonaktif')) DEFAULT 'aktif',
      photo_color TEXT NOT NULL DEFAULT '#6366f1',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in_time TEXT DEFAULT NULL,
      check_out_time TEXT DEFAULT NULL,
      status TEXT NOT NULL CHECK (status IN ('Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha')),
      scan_method TEXT NOT NULL DEFAULT 'qr',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_logs(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_logs(student_id);
    CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name);

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      jam_masuk TEXT NOT NULL DEFAULT '07:15',
      toleransi_menit INTEGER NOT NULL DEFAULT 15,
      jam_pulang TEXT NOT NULL DEFAULT '14:30',
      cooldown_menit INTEGER NOT NULL DEFAULT 3,
      suara_scan INTEGER NOT NULL DEFAULT 1,
      auto_focus_kiosk INTEGER NOT NULL DEFAULT 1,
      tema_kartu TEXT NOT NULL DEFAULT 'cosmic',
      operator_name TEXT NOT NULL DEFAULT 'Operator Sekolah',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  ensureDefaultSchoolAndSettings(db);
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM students').get();
  if (countRow.cnt === 0) {
    seedDemoData(db);
  }

  return db;
}

/**
 * Ensure singleton rows exist for school_profile and settings.
 * @param {DatabaseSync} db
 */
export function ensureDefaultSchoolAndSettings(db) {
  const now = new Date().toISOString();

  const schoolExists = db.prepare('SELECT id FROM school_profile WHERE id = 1').get();
  if (!schoolExists) {
    db.prepare(`
      INSERT INTO school_profile (
        id, name, npsn, jenjang, address, phone, email, website,
        principal_name, principal_nip, academic_year, semester, logo_data, updated_at
      ) VALUES (
        1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?
      )
    `).run(
      'SMA Negeri 1 Nusantara',
      '20109876',
      'SMA',
      'Jl. Pendidikan Merdeka No. 45, Nusantara',
      '(021) 555-0148',
      'info@sman1nusantara.sch.id',
      'https://sman1nusantara.sch.id',
      'Dr. Hendra Wijaya, M.Pd.',
      '197504122000031004',
      '2026/2027',
      'Ganjil',
      now
    );
  }

  const settingsExists = db.prepare('SELECT id FROM settings WHERE id = 1').get();
  if (!settingsExists) {
    db.prepare(`
      INSERT INTO settings (
        id, jam_masuk, toleransi_menit, jam_pulang, cooldown_menit,
        suara_scan, auto_focus_kiosk, tema_kartu, operator_name, updated_at
      ) VALUES (1, '07:15', 15, '14:30', 3, 1, 1, 'cosmic', 'Ankit Pratama', ?)
    `).run(now);
  }
}

/**
 * Seed realistic Indonesian student and multi-day attendance demo data.
 * @param {DatabaseSync} db
 */
export function seedDemoData(db) {
  const now = new Date().toISOString();
  const sampleStudents = [
    { nis: '26001', nisn: '0091234501', name: 'Aulia Rahma Putri', class_name: 'X-A', gender: 'P', parent_phone: '081234560001', address: 'Jl. Melati No. 12' },
    { nis: '26002', nisn: '0091234502', name: 'Bagas Prakoso', class_name: 'X-A', gender: 'L', parent_phone: '081234560002', address: 'Jl. Kenanga No. 8' },
    { nis: '26003', nisn: '0091234503', name: 'Citra Dewi Lestari', class_name: 'X-A', gender: 'P', parent_phone: '081234560003', address: 'Jl. Anggrek No. 21' },
    { nis: '26004', nisn: '0091234504', name: 'Dimas Aditya Saputra', class_name: 'X-A', gender: 'L', parent_phone: '081234560004', address: 'Jl. Dahlia No. 5' },
    { nis: '26005', nisn: '0091234505', name: 'Eka Nurul Hidayah', class_name: 'X-B', gender: 'P', parent_phone: '081234560005', address: 'Jl. Mawar No. 17' },
    { nis: '26006', nisn: '0091234506', name: 'Fajar Ramadhan', class_name: 'X-B', gender: 'L', parent_phone: '081234560006', address: 'Jl. Flamboyan No. 3' },
    { nis: '26007', nisn: '0091234507', name: 'Gita Maharani', class_name: 'X-B', gender: 'P', parent_phone: '081234560007', address: 'Jl. Cempaka No. 14' },
    { nis: '26008', nisn: '0091234508', name: 'Hendra Gunawan', class_name: 'X-B', gender: 'L', parent_phone: '081234560008', address: 'Jl. Teratai No. 9' },
    { nis: '26009', nisn: '0081234509', name: 'Intan Permata Sari', class_name: 'XI-IPA-1', gender: 'P', parent_phone: '081234560009', address: 'Jl. Kamboja No. 22' },
    { nis: '26010', nisn: '0081234510', name: 'Joko Santoso', class_name: 'XI-IPA-1', gender: 'L', parent_phone: '081234560010', address: 'Jl. Merdeka No. 40' },
    { nis: '26011', nisn: '0081234511', name: 'Kartika Sari', class_name: 'XI-IPA-1', gender: 'P', parent_phone: '081234560011', address: 'Jl. Diponegoro No. 6' },
    { nis: '26012', nisn: '0081234512', name: 'Lukman Hakim', class_name: 'XI-IPA-1', gender: 'L', parent_phone: '081234560012', address: 'Jl. Sudirman No. 19' },
    { nis: '26013', nisn: '0071234513', name: 'Maya Puspita', class_name: 'XII-IPA-1', gender: 'P', parent_phone: '081234560013', address: 'Jl. Ahmad Yani No. 11' },
    { nis: '26014', nisn: '0071234514', name: 'Naufal Rizky', class_name: 'XII-IPA-1', gender: 'L', parent_phone: '081234560014', address: 'Jl. Pemuda No. 28' },
    { nis: '26015', nisn: '0071234515', name: 'Olivia Azzahra', class_name: 'XII-IPA-1', gender: 'P', parent_phone: '081234560015', address: 'Jl. Kartini No. 7' },
    { nis: '26016', nisn: '0071234516', name: 'Putra Mahendra', class_name: 'XII-IPA-1', gender: 'L', parent_phone: '081234560016', address: 'Jl. Gatot Subroto No. 31' }
  ];

  const insertStudent = db.prepare(`
    INSERT INTO students (
      nis, nisn, name, class_name, gender, parent_phone, address, qr_token, status, photo_color, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?, ?, ?)
  `);

  const studentIds = [];
  sampleStudents.forEach((s, idx) => {
    const token = `ABS-${s.nisn}-DEMO${String(idx + 1).padStart(2, '0')}`;
    const color = AVATAR_COLORS[idx % AVATAR_COLORS.length];
    const res = insertStudent.run(
      s.nis, s.nisn, s.name, s.class_name, s.gender, s.parent_phone, s.address, token, color, now, now
    );
    studentIds.push({ id: Number(res.lastInsertRowid), idx });
  });

  // Seed last 7 days (including today) with realistic patterns + 1 anomaly student (idx 5 / Fajar Ramadhan)
  const insertLog = db.prepare(`
    INSERT OR IGNORE INTO attendance_logs (
      student_id, date, check_in_time, check_out_time, status, scan_method, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const today = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateStr = toLocalDateString(d);
    const isToday = offset === 0;

    for (const { id, idx } of studentIds) {
      // Leave 2 students unscanned today so user can test Scan Absen immediately!
      if (isToday && (idx === 1 || idx === 15)) {
        continue;
      }

      let status = 'Hadir';
      let checkIn = `06:${String(48 + ((idx * 3 + offset) % 24)).padStart(2, '0')}:12`;
      let checkOut = isToday ? null : `14:${String(32 + (idx % 20)).padStart(2, '0')}:05`;
      let notes = '';

      if (idx === 5 && offset <= 2) {
        status = 'Alpha';
        checkIn = null;
        checkOut = null;
        notes = 'Tanpa keterangan';
      } else if ((idx + offset) % 11 === 0) {
        status = 'Terlambat';
        checkIn = `07:${String(33 + (idx % 18)).padStart(2, '0')}:44`;
        notes = 'Terlambat datang';
      } else if ((idx + offset) % 17 === 0) {
        status = 'Izin';
        checkIn = null;
        checkOut = null;
        notes = 'Izin keperluan keluarga';
      } else if ((idx + offset) % 23 === 0) {
        status = 'Sakit';
        checkIn = null;
        checkOut = null;
        notes = 'Surat keterangan dokter';
      }

      insertLog.run(
        id,
        dateStr,
        checkIn,
        checkOut,
        status,
        checkIn ? 'qr' : 'manual',
        notes,
        now,
        now
      );
    }
  }
}
