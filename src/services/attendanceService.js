import {
  ensureDefaultSchoolAndSettings,
  generateQrToken,
  seedDemoData,
  toLocalDateString,
  toLocalTimeString
} from '../db/database.js';

const VALID_STATUSES = ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'];
const AVATAR_COLORS = [
  '#4f46e5', '#7c3aed', '#06b6d4', '#ec4899',
  '#3b82f6', '#8b5cf6', '#14b8a6', '#6366f1'
];

/**
 * Convert HH:MM or HH:MM:SS string to total minutes from midnight.
 * @param {string} timeStr
 * @returns {number}
 */
export function parseTimeToMinutes(timeStr) {
  const [h = '0', m = '0'] = String(timeStr).split(':');
  return Number(h) * 60 + Number(m);
}

/**
 * Create an Error with an HTTP status code attached.
 * @param {number} statusCode
 * @param {string} message
 * @returns {Error & { statusCode: number }}
 */
export function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * Service encapsulating all attendance, student, school, dashboard, settings, and reset operations.
 */
export class AttendanceService {
  /**
   * @param {import('node:sqlite').DatabaseSync} db
   */
  constructor(db) {
    this.db = db;
  }

  /**
   * Record an entry in audit_logs.
   * @param {string} action
   * @param {string} detail
   */
  logAudit(action, detail = '') {
    this.db.prepare(
      'INSERT INTO audit_logs (action, detail, created_at) VALUES (?, ?, ?)'
    ).run(action, detail, new Date().toISOString());
  }

  // ==================== SCHOOL PROFILE ====================

  getSchoolProfile() {
    ensureDefaultSchoolAndSettings(this.db);
    return this.db.prepare('SELECT * FROM school_profile WHERE id = 1').get();
  }

  updateSchoolProfile(payload) {
    ensureDefaultSchoolAndSettings(this.db);
    const current = this.getSchoolProfile();
    const name = String(payload.name ?? current.name).trim();
    if (!name) {
      throw createHttpError(400, 'Nama sekolah wajib diisi.');
    }

    const updatedAt = new Date().toISOString();
    this.db.prepare(`
      UPDATE school_profile SET
        name = ?, npsn = ?, jenjang = ?, address = ?, phone = ?, email = ?,
        website = ?, principal_name = ?, principal_nip = ?, academic_year = ?,
        semester = ?, logo_data = ?, updated_at = ?
      WHERE id = 1
    `).run(
      name,
      String(payload.npsn ?? current.npsn).trim(),
      String(payload.jenjang ?? current.jenjang).trim(),
      String(payload.address ?? current.address).trim(),
      String(payload.phone ?? current.phone).trim(),
      String(payload.email ?? current.email).trim(),
      String(payload.website ?? current.website).trim(),
      String(payload.principal_name ?? current.principal_name).trim(),
      String(payload.principal_nip ?? current.principal_nip).trim(),
      String(payload.academic_year ?? current.academic_year).trim(),
      String(payload.semester ?? current.semester).trim(),
      String(payload.logo_data ?? current.logo_data),
      updatedAt
    );

    this.logAudit('UPDATE_SCHOOL', `Memperbarui profil sekolah: ${name}`);
    return this.getSchoolProfile();
  }

  // ==================== SETTINGS ====================

  getSettings() {
    ensureDefaultSchoolAndSettings(this.db);
    return this.db.prepare('SELECT * FROM settings WHERE id = 1').get();
  }

  updateSettings(payload) {
    ensureDefaultSchoolAndSettings(this.db);
    const current = this.getSettings();

    const jamMasuk = String(payload.jam_masuk ?? current.jam_masuk).trim();
    const jamPulang = String(payload.jam_pulang ?? current.jam_pulang).trim();
    const toleransi = Number(payload.toleransi_menit ?? current.toleransi_menit);
    const cooldown = Number(payload.cooldown_menit ?? current.cooldown_menit);

    if (!/^\d{2}:\d{2}$/.test(jamMasuk) || !/^\d{2}:\d{2}$/.test(jamPulang)) {
      throw createHttpError(400, 'Format jam masuk/pulang harus HH:MM.');
    }
    if (!Number.isFinite(toleransi) || toleransi < 0 || toleransi > 180) {
      throw createHttpError(400, 'Toleransi keterlambatan harus 0–180 menit.');
    }
    if (!Number.isFinite(cooldown) || cooldown < 0 || cooldown > 120) {
      throw createHttpError(400, 'Cooldown scan harus 0–120 menit.');
    }

    const updatedAt = new Date().toISOString();
    this.db.prepare(`
      UPDATE settings SET
        jam_masuk = ?, toleransi_menit = ?, jam_pulang = ?, cooldown_menit = ?,
        suara_scan = ?, auto_focus_kiosk = ?, tema_kartu = ?, operator_name = ?, updated_at = ?
      WHERE id = 1
    `).run(
      jamMasuk,
      Math.round(toleransi),
      jamPulang,
      Math.round(cooldown),
      payload.suara_scan !== undefined ? (payload.suara_scan ? 1 : 0) : current.suara_scan,
      payload.auto_focus_kiosk !== undefined ? (payload.auto_focus_kiosk ? 1 : 0) : current.auto_focus_kiosk,
      String(payload.tema_kartu ?? current.tema_kartu) === 'official' ? 'official' : 'cosmic',
      String(payload.operator_name ?? current.operator_name).trim() || 'Operator Sekolah',
      updatedAt
    );

    this.logAudit('UPDATE_SETTINGS', `Jam masuk ${jamMasuk}, toleransi ${toleransi}m`);
    return this.getSettings();
  }

  // ==================== STUDENTS ====================

  listStudents({ search = '', className = '', status = '' } = {}) {
    const clauses = [];
    const params = [];

    if (search.trim()) {
      const like = `%${search.trim()}%`;
      clauses.push('(name LIKE ? OR nis LIKE ? OR nisn LIKE ? OR class_name LIKE ? OR qr_token LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (className.trim() && className !== 'ALL') {
      clauses.push('class_name = ?');
      params.push(className.trim());
    }
    if (status.trim() && status !== 'ALL') {
      clauses.push('status = ?');
      params.push(status.trim());
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const students = this.db
      .prepare(`SELECT * FROM students ${where} ORDER BY class_name ASC, name ASC`)
      .all(...params);

    const classes = this.db
      .prepare('SELECT DISTINCT class_name FROM students ORDER BY class_name ASC')
      .all()
      .map((r) => r.class_name);

    return { students, classes };
  }

  getStudentById(id) {
    const student = this.db.prepare('SELECT * FROM students WHERE id = ?').get(Number(id));
    if (!student) {
      throw createHttpError(404, 'Siswa tidak ditemukan.');
    }
    return student;
  }

  createStudent(payload) {
    const nis = String(payload.nis ?? '').trim();
    const nisn = String(payload.nisn ?? '').trim();
    const name = String(payload.name ?? '').trim();
    const className = String(payload.class_name ?? '').trim();
    const gender = payload.gender === 'P' ? 'P' : 'L';
    const parentPhone = String(payload.parent_phone ?? '').trim();
    const address = String(payload.address ?? '').trim();
    const status = payload.status === 'nonaktif' ? 'nonaktif' : 'aktif';

    if (!nis || !nisn || !name || !className) {
      throw createHttpError(400, 'NIS, NISN, Nama Lengkap, dan Kelas wajib diisi.');
    }

    const dup = this.db
      .prepare('SELECT id FROM students WHERE nis = ? OR nisn = ?')
      .get(nis, nisn);
    if (dup) {
      throw createHttpError(409, 'NIS atau NISN sudah terdaftar.');
    }

    const now = new Date().toISOString();
    const qrToken = String(payload.qr_token || generateQrToken(nisn)).trim();
    const color = payload.photo_color || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const result = this.db.prepare(`
      INSERT INTO students (
        nis, nisn, name, class_name, gender, parent_phone, address,
        qr_token, status, photo_color, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(nis, nisn, name, className, gender, parentPhone, address, qrToken, status, color, now, now);

    this.logAudit('CREATE_STUDENT', `Menambahkan siswa ${name} (${nisn})`);
    return this.getStudentById(Number(result.lastInsertRowid));
  }

  updateStudent(id, payload) {
    const existing = this.getStudentById(id);
    const nis = String(payload.nis ?? existing.nis).trim();
    const nisn = String(payload.nisn ?? existing.nisn).trim();
    const name = String(payload.name ?? existing.name).trim();
    const className = String(payload.class_name ?? existing.class_name).trim();
    const gender = payload.gender === 'P' ? 'P' : payload.gender === 'L' ? 'L' : existing.gender;
    const parentPhone = String(payload.parent_phone ?? existing.parent_phone).trim();
    const address = String(payload.address ?? existing.address).trim();
    const status = payload.status === 'nonaktif' ? 'nonaktif' : payload.status === 'aktif' ? 'aktif' : existing.status;

    if (!nis || !nisn || !name || !className) {
      throw createHttpError(400, 'NIS, NISN, Nama Lengkap, dan Kelas wajib diisi.');
    }

    const dup = this.db
      .prepare('SELECT id FROM students WHERE (nis = ? OR nisn = ?) AND id != ?')
      .get(nis, nisn, existing.id);
    if (dup) {
      throw createHttpError(409, 'NIS atau NISN sudah digunakan oleh siswa lain.');
    }

    const qrToken = payload.regenerate_qr ? generateQrToken(nisn) : existing.qr_token;
    const updatedAt = new Date().toISOString();

    this.db.prepare(`
      UPDATE students SET
        nis = ?, nisn = ?, name = ?, class_name = ?, gender = ?,
        parent_phone = ?, address = ?, qr_token = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(nis, nisn, name, className, gender, parentPhone, address, qrToken, status, updatedAt, existing.id);

    this.logAudit('UPDATE_STUDENT', `Memperbarui siswa ${name} (${nisn})`);
    return this.getStudentById(existing.id);
  }

  deleteStudent(id) {
    const existing = this.getStudentById(id);
    this.db.prepare('DELETE FROM students WHERE id = ?').run(existing.id);
    this.logAudit('DELETE_STUDENT', `Menghapus siswa ${existing.name} (${existing.nisn})`);
    return { deleted: true, id: existing.id };
  }

  importStudents(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw createHttpError(400, 'Data import siswa kosong.');
    }

    let inserted = 0;
    let skipped = 0;
    const errors = [];

    this.db.exec('BEGIN');
    try {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const nis = String(row.nis ?? '').trim();
        const nisn = String(row.nisn ?? '').trim();
        const name = String(row.name ?? '').trim();
        const className = String(row.class_name ?? row.kelas ?? '').trim();

        if (!nis || !nisn || !name || !className) {
          skipped++;
          errors.push(`Baris ${i + 1}: NIS, NISN, Nama, atau Kelas tidak lengkap.`);
          continue;
        }

        const dup = this.db.prepare('SELECT id FROM students WHERE nis = ? OR nisn = ?').get(nis, nisn);
        if (dup) {
          skipped++;
          errors.push(`Baris ${i + 1}: ${name} (${nisn}) sudah terdaftar.`);
          continue;
        }

        const now = new Date().toISOString();
        const gender = String(row.gender ?? row.jk ?? 'L').toUpperCase() === 'P' ? 'P' : 'L';
        const color = AVATAR_COLORS[(inserted + i) % AVATAR_COLORS.length];

        this.db.prepare(`
          INSERT INTO students (
            nis, nisn, name, class_name, gender, parent_phone, address,
            qr_token, status, photo_color, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?, ?, ?)
        `).run(
          nis,
          nisn,
          name,
          className,
          gender,
          String(row.parent_phone ?? row.hp ?? '').trim(),
          String(row.address ?? row.alamat ?? '').trim(),
          generateQrToken(nisn),
          color,
          now,
          now
        );
        inserted++;
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.logAudit('IMPORT_STUDENTS', `Import ${inserted} siswa berhasil, ${skipped} dilewati`);
    return { inserted, skipped, errors: errors.slice(0, 10) };
  }

  // ==================== ATTENDANCE & SCANNING ====================

  /**
   * Process a QR/NIS/NISN scan for check-in or check-out.
   * @param {{ code: string, mode?: 'auto'|'in'|'out', method?: string, now?: Date }} payload
   */
  scanAttendance(payload) {
    const rawCode = String(payload.code ?? '').trim();
    if (!rawCode) {
      throw createHttpError(400, 'Kode QR, NIS, atau NISN tidak boleh kosong.');
    }

    // Support both raw token (`ABS-xxx`), JSON payload, or direct NIS/NISN lookup
    let lookup = rawCode;
    if (rawCode.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawCode);
        lookup = String(parsed.token || parsed.nisn || parsed.nis || rawCode).trim();
      } catch {
        // Keep raw string if invalid JSON
      }
    }

    const student = this.db.prepare(`
      SELECT * FROM students
      WHERE qr_token = ? OR nisn = ? OR nis = ?
      LIMIT 1
    `).get(lookup, lookup, lookup);

    if (!student) {
      throw createHttpError(404, `Kartu atau identitas "${rawCode}" tidak dikenali.`);
    }
    if (student.status !== 'aktif') {
      throw createHttpError(403, `Siswa ${student.name} berstatus nonaktif.`);
    }

    const now = payload.now instanceof Date ? payload.now : new Date();
    const dateStr = toLocalDateString(now);
    const timeStr = toLocalTimeString(now);
    const settings = this.getSettings();
    const mode = payload.mode || 'auto';
    const method = String(payload.method || 'qr').trim();

    const existing = this.db
      .prepare('SELECT * FROM attendance_logs WHERE student_id = ? AND date = ?')
      .get(student.id, dateStr);

    const nowIso = now.toISOString();

    // Check-in path
    if (!existing) {
      if (mode === 'out') {
        throw createHttpError(400, `${student.name} belum melakukan absen masuk hari ini.`);
      }

      const currentMinutes = parseTimeToMinutes(timeStr);
      const limitMinutes = parseTimeToMinutes(settings.jam_masuk) + Number(settings.toleransi_menit);
      const status = currentMinutes > limitMinutes ? 'Terlambat' : 'Hadir';
      const notes = status === 'Terlambat'
        ? `Melewati batas ${settings.jam_masuk} (+${settings.toleransi_menit}m)`
        : 'Tepat waktu';

      const res = this.db.prepare(`
        INSERT INTO attendance_logs (
          student_id, date, check_in_time, check_out_time, status, scan_method, notes, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)
      `).run(student.id, dateStr, timeStr, status, method, notes, nowIso, nowIso);

      const log = this.db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(Number(res.lastInsertRowid));
      return {
        action: 'check_in',
        message: `${student.name} berhasil absen masuk (${status})`,
        student,
        log
      };
    }

    // Existing log today
    if (mode === 'in') {
      throw createHttpError(409, `${student.name} sudah tercatat absen masuk hari ini (${existing.check_in_time || existing.status}).`);
    }

    if (existing.check_out_time) {
      throw createHttpError(409, `${student.name} sudah melakukan absen masuk & pulang hari ini.`);
    }

    // Cooldown guard between check-in and check-out
    if (existing.check_in_time && settings.cooldown_menit > 0) {
      const inMins = parseTimeToMinutes(existing.check_in_time);
      const curMins = parseTimeToMinutes(timeStr);
      const diff = curMins - inMins;
      if (diff >= 0 && diff < settings.cooldown_menit) {
        throw createHttpError(
          429,
          `${student.name} baru saja scan masuk pukul ${existing.check_in_time}. Tunggu ${settings.cooldown_menit} menit untuk scan pulang.`
        );
      }
    }

    this.db.prepare(`
      UPDATE attendance_logs SET check_out_time = ?, updated_at = ? WHERE id = ?
    `).run(timeStr, nowIso, existing.id);

    const updatedLog = this.db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(existing.id);
    return {
      action: 'check_out',
      message: `${student.name} berhasil absen pulang pukul ${timeStr}`,
      student,
      log: updatedLog
    };
  }

  /**
   * Create or update a manual attendance record.
   */
  recordManualAttendance(payload) {
    const studentId = Number(payload.student_id);
    const date = String(payload.date || toLocalDateString()).trim();
    const status = String(payload.status || '').trim();
    const notes = String(payload.notes || '').trim();
    const checkInTime = payload.check_in_time ? String(payload.check_in_time).trim() : null;
    const checkOutTime = payload.check_out_time ? String(payload.check_out_time).trim() : null;

    if (!studentId || !VALID_STATUSES.includes(status)) {
      throw createHttpError(400, 'Siswa dan status kehadiran valid (Hadir/Terlambat/Izin/Sakit/Alpha) wajib dipilih.');
    }

    const student = this.getStudentById(studentId);
    const nowIso = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT * FROM attendance_logs WHERE student_id = ? AND date = ?')
      .get(student.id, date);

    const resolvedCheckIn = (status === 'Hadir' || status === 'Terlambat')
      ? (checkInTime || existing?.check_in_time || toLocalTimeString())
      : null;
    const resolvedCheckOut = (status === 'Hadir' || status === 'Terlambat')
      ? (checkOutTime ?? existing?.check_out_time ?? null)
      : null;

    if (existing) {
      this.db.prepare(`
        UPDATE attendance_logs SET
          status = ?, check_in_time = ?, check_out_time = ?, scan_method = 'manual', notes = ?, updated_at = ?
        WHERE id = ?
      `).run(status, resolvedCheckIn, resolvedCheckOut, notes, nowIso, existing.id);
      return this.db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(existing.id);
    }

    const res = this.db.prepare(`
      INSERT INTO attendance_logs (
        student_id, date, check_in_time, check_out_time, status, scan_method, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'manual', ?, ?, ?)
    `).run(student.id, date, resolvedCheckIn, resolvedCheckOut, status, notes, nowIso, nowIso);

    return this.db.prepare('SELECT * FROM attendance_logs WHERE id = ?').get(Number(res.lastInsertRowid));
  }

  deleteAttendanceLog(id) {
    const existing = this.db.prepare('SELECT id FROM attendance_logs WHERE id = ?').get(Number(id));
    if (!existing) {
      throw createHttpError(404, 'Log absensi tidak ditemukan.');
    }
    this.db.prepare('DELETE FROM attendance_logs WHERE id = ?').run(existing.id);
    return { deleted: true, id: existing.id };
  }

  /**
   * Filter attendance records and calculate summary counters.
   */
  getRekap({ dateFrom = '', dateTo = '', className = '', status = '', search = '' } = {}) {
    const today = toLocalDateString();
    const from = dateFrom.trim() || today;
    const to = dateTo.trim() || today;

    const clauses = ['a.date >= ?', 'a.date <= ?'];
    const params = [from, to];

    if (className.trim() && className !== 'ALL') {
      clauses.push('s.class_name = ?');
      params.push(className.trim());
    }
    if (status.trim() && status !== 'ALL') {
      clauses.push('a.status = ?');
      params.push(status.trim());
    }
    if (search.trim()) {
      const like = `%${search.trim()}%`;
      clauses.push('(s.name LIKE ? OR s.nis LIKE ? OR s.nisn LIKE ?)');
      params.push(like, like, like);
    }

    const records = this.db.prepare(`
      SELECT
        a.id, a.student_id, a.date, a.check_in_time, a.check_out_time,
        a.status, a.scan_method, a.notes, a.updated_at,
        s.nis, s.nisn, s.name, s.class_name, s.gender, s.photo_color
      FROM attendance_logs a
      JOIN students s ON s.id = a.student_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY a.date DESC, COALESCE(a.check_in_time, '99:99:99') ASC, s.name ASC
    `).all(...params);

    const summary = {
      total: records.length,
      Hadir: 0,
      Terlambat: 0,
      Izin: 0,
      Sakit: 0,
      Alpha: 0
    };
    for (const r of records) {
      if (summary[r.status] !== undefined) {
        summary[r.status]++;
      }
    }
    const presentCount = summary.Hadir + summary.Terlambat;
    summary.attendanceRate = summary.total > 0 ? Math.round((presentCount / summary.total) * 100) : 0;

    return { records, summary, filters: { dateFrom: from, dateTo: to, className, status, search } };
  }

  exportRekapCsv(filters) {
    const { records } = this.getRekap(filters);
    const header = ['Tanggal', 'NIS', 'NISN', 'Nama Siswa', 'Kelas', 'Status', 'Jam Masuk', 'Jam Pulang', 'Metode', 'Catatan'];
    const escapeCell = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const lines = [
      header.map(escapeCell).join(','),
      ...records.map((r) => [
        r.date, r.nis, r.nisn, r.name, r.class_name, r.status,
        r.check_in_time || '-', r.check_out_time || '-', r.scan_method, r.notes || ''
      ].map(escapeCell).join(','))
    ];
    return lines.join('\r\n');
  }

  // ==================== DASHBOARD ANALYTICS ====================

  getDashboardData(days = 7) {
    const today = toLocalDateString();
    const totalStudents = this.db.prepare("SELECT COUNT(*) AS cnt FROM students WHERE status = 'aktif'").get().cnt;
    const totalAllStudents = this.db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;

    const todayLogs = this.db.prepare(`
      SELECT a.*, s.name, s.nisn, s.class_name, s.photo_color
      FROM attendance_logs a
      JOIN students s ON s.id = a.student_id
      WHERE a.date = ?
      ORDER BY a.updated_at DESC
    `).all(today);

    const counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpha: 0 };
    for (const log of todayLogs) {
      if (counts[log.status] !== undefined) counts[log.status]++;
    }

    const presentToday = counts.Hadir + counts.Terlambat;
    const belumAbsen = Math.max(0, totalStudents - todayLogs.length);
    const attendanceRate = totalStudents > 0 ? Math.round((presentToday / totalStudents) * 100) : 0;
    const onTimeRate = presentToday > 0 ? Math.round((counts.Hadir / presentToday) * 100) : 0;
    const permitRate = totalStudents > 0 ? Math.round(((counts.Izin + counts.Sakit) / totalStudents) * 100) : 0;

    // Multi-day trend series
    const trendDays = Math.min(Math.max(Number(days) || 7, 5), 30);
    const trend = [];
    const baseDate = new Date();
    for (let i = trendDays - 1; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() - i);
      const dateStr = toLocalDateString(d);
      const dayStats = this.db.prepare(`
        SELECT
          SUM(CASE WHEN status = 'Hadir' THEN 1 ELSE 0 END) AS hadir,
          SUM(CASE WHEN status = 'Terlambat' THEN 1 ELSE 0 END) AS terlambat,
          SUM(CASE WHEN status IN ('Izin','Sakit') THEN 1 ELSE 0 END) AS izin_sakit,
          SUM(CASE WHEN status = 'Alpha' THEN 1 ELSE 0 END) AS alpha
        FROM attendance_logs WHERE date = ?
      `).get(dateStr);

      trend.push({
        date: dateStr,
        label: dateStr.slice(5),
        hadir: Number(dayStats?.hadir || 0),
        terlambat: Number(dayStats?.terlambat || 0),
        izinSakit: Number(dayStats?.izin_sakit || 0),
        alpha: Number(dayStats?.alpha || 0)
      });
    }

    // Class breakdown for today
    const classBreakdown = this.db.prepare(`
      SELECT
        s.class_name,
        COUNT(s.id) AS total_siswa,
        SUM(CASE WHEN a.status IN ('Hadir', 'Terlambat') THEN 1 ELSE 0 END) AS hadir,
        SUM(CASE WHEN a.status = 'Terlambat' THEN 1 ELSE 0 END) AS terlambat,
        SUM(CASE WHEN a.status = 'Alpha' THEN 1 ELSE 0 END) AS alpha
      FROM students s
      LEFT JOIN attendance_logs a ON a.student_id = s.id AND a.date = ?
      WHERE s.status = 'aktif'
      GROUP BY s.class_name
      ORDER BY s.class_name ASC
    `).all(today);

    // Anomaly detection: students with >= 2 Alpha or Terlambat in last 7 days
    const startWindow = trend[0]?.date || today;
    const anomalies = this.db.prepare(`
      SELECT
        s.id, s.name, s.nisn, s.class_name,
        SUM(CASE WHEN a.status = 'Alpha' THEN 1 ELSE 0 END) AS alpha_count,
        SUM(CASE WHEN a.status = 'Terlambat' THEN 1 ELSE 0 END) AS late_count
      FROM students s
      JOIN attendance_logs a ON a.student_id = s.id
      WHERE a.date >= ? AND a.date <= ?
      GROUP BY s.id
      HAVING alpha_count >= 2 OR late_count >= 2
      ORDER BY alpha_count DESC, late_count DESC
      LIMIT 5
    `).all(startWindow, today);

    // Smart insights
    const insights = [];
    if (anomalies.length > 0) {
      const top = anomalies[0];
      insights.push(
        `${top.name} (${top.class_name}) tercatat ${top.alpha_count}x Alpha dan ${top.late_count}x Terlambat dalam ${trendDays} hari terakhir. Disarankan tindak lanjut wali kelas.`
      );
    }
    if (belumAbsen > 0) {
      insights.push(`${belumAbsen} siswa aktif belum melakukan scan absensi hari ini.`);
    } else if (totalStudents > 0) {
      insights.push('Seluruh siswa aktif telah tercatat status kehadirannya hari ini.');
    }
    if (classBreakdown.length > 0) {
      const bestClass = [...classBreakdown].sort((a, b) => {
        const ra = a.total_siswa ? a.hadir / a.total_siswa : 0;
        const rb = b.total_siswa ? b.hadir / b.total_siswa : 0;
        return rb - ra;
      })[0];
      if (bestClass) {
        const pct = bestClass.total_siswa ? Math.round((bestClass.hadir / bestClass.total_siswa) * 100) : 0;
        insights.push(`Kelas ${bestClass.class_name} mencatat tingkat kehadiran tertinggi hari ini (${pct}%).`);
      }
    }

    return {
      date: today,
      kpis: {
        totalStudents,
        totalAllStudents,
        presentToday,
        hadirCount: counts.Hadir,
        terlambatCount: counts.Terlambat,
        izinSakitCount: counts.Izin + counts.Sakit,
        alphaCount: counts.Alpha,
        belumAbsen,
        attendanceRate,
        onTimeRate,
        permitRate
      },
      trend,
      classBreakdown,
      anomalies,
      insights,
      recentScans: todayLogs.slice(0, 8)
    };
  }

  // ==================== BACKUP & RESET ====================

  exportBackup() {
    return {
      exported_at: new Date().toISOString(),
      school_profile: this.getSchoolProfile(),
      settings: this.getSettings(),
      students: this.db.prepare('SELECT * FROM students ORDER BY id ASC').all(),
      attendance_logs: this.db.prepare('SELECT * FROM attendance_logs ORDER BY id ASC').all()
    };
  }

  restoreBackup(backup) {
    if (!backup || !Array.isArray(backup.students) || !Array.isArray(backup.attendance_logs)) {
      throw createHttpError(400, 'Format file backup JSON tidak valid.');
    }

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM attendance_logs; DELETE FROM students;');
      if (backup.school_profile) {
        this.updateSchoolProfile(backup.school_profile);
      }
      if (backup.settings) {
        this.updateSettings(backup.settings);
      }

      const idMap = new Map();
      const insertStudent = this.db.prepare(`
        INSERT INTO students (
          nis, nisn, name, class_name, gender, parent_phone, address, qr_token, status, photo_color, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of backup.students) {
        const res = insertStudent.run(
          s.nis, s.nisn, s.name, s.class_name, s.gender || 'L',
          s.parent_phone || '', s.address || '', s.qr_token || generateQrToken(s.nisn),
          s.status || 'aktif', s.photo_color || '#6366f1',
          s.created_at || new Date().toISOString(), s.updated_at || new Date().toISOString()
        );
        idMap.set(s.id, Number(res.lastInsertRowid));
      }

      const insertLog = this.db.prepare(`
        INSERT INTO attendance_logs (
          student_id, date, check_in_time, check_out_time, status, scan_method, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of backup.attendance_logs) {
        const mappedId = idMap.get(a.student_id);
        if (!mappedId) continue;
        insertLog.run(
          mappedId, a.date, a.check_in_time || null, a.check_out_time || null,
          a.status, a.scan_method || 'qr', a.notes || '',
          a.created_at || new Date().toISOString(), a.updated_at || new Date().toISOString()
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.logAudit('RESTORE_BACKUP', `Pulihkan ${backup.students.length} siswa dan ${backup.attendance_logs.length} log`);
    return { restored: true, students: backup.students.length, logs: backup.attendance_logs.length };
  }

  getResetOverview() {
    const today = toLocalDateString();
    return {
      todayLogs: this.db.prepare('SELECT COUNT(*) AS cnt FROM attendance_logs WHERE date = ?').get(today).cnt,
      totalLogs: this.db.prepare('SELECT COUNT(*) AS cnt FROM attendance_logs').get().cnt,
      totalStudents: this.db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt,
      recentAudits: this.db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 8').all()
    };
  }

  executeReset({ scope, confirmText }) {
    if (String(confirmText ?? '').trim().toUpperCase() !== 'RESET') {
      throw createHttpError(400, 'Ketik kata konfirmasi "RESET" untuk melanjutkan.');
    }

    const today = toLocalDateString();
    let affected = 0;

    if (scope === 'attendance_today') {
      const info = this.db.prepare('DELETE FROM attendance_logs WHERE date = ?').run(today);
      affected = Number(info.changes);
      this.logAudit('RESET_TODAY', `Menghapus ${affected} log absensi tanggal ${today}`);
    } else if (scope === 'attendance_all') {
      const info = this.db.prepare('DELETE FROM attendance_logs').run();
      affected = Number(info.changes);
      this.logAudit('RESET_ALL_ATTENDANCE', `Menghapus seluruh ${affected} log absensi`);
    } else if (scope === 'students_all') {
      const info = this.db.prepare('DELETE FROM students').run();
      affected = Number(info.changes);
      this.logAudit('RESET_STUDENTS', `Menghapus ${affected} data siswa beserta log terkait`);
    } else if (scope === 'demo_seed') {
      this.db.exec('DELETE FROM attendance_logs; DELETE FROM students; DELETE FROM school_profile; DELETE FROM settings;');
      ensureDefaultSchoolAndSettings(this.db);
      seedDemoData(this.db);
      affected = this.db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;
      this.logAudit('RESET_DEMO_SEED', `Mengembalikan data demo awal (${affected} siswa)`);
    } else {
      throw createHttpError(400, 'Scope reset tidak dikenali.');
    }

    return { scope, affected, overview: this.getResetOverview() };
  }
}
