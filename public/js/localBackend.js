const STORAGE_KEY = 'absensi_digital_db_v1';

const AVATAR_COLORS = [
  '#4f46e5', '#7c3aed', '#06b6d4', '#ec4899',
  '#3b82f6', '#8b5cf6', '#14b8a6', '#6366f1'
];

const VALID_STATUSES = ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'];

function localDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localTime(d = new Date()) {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function toMinutes(t) {
  const [h = '0', m = '0'] = String(t).split(':');
  return Number(h) * 60 + Number(m);
}

function genToken(nisn) {
  const rand = Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0');
  return `ABS-${nisn}-${rand}`;
}

function defaultSchool() {
  return {
    id: 1,
    name: 'SMA Negeri 1 Nusantara',
    npsn: '20109876',
    jenjang: 'SMA',
    address: 'Jl. Pendidikan Merdeka No. 45, Nusantara',
    phone: '(021) 555-0148',
    email: 'info@sman1nusantara.sch.id',
    website: 'https://sman1nusantara.sch.id',
    principal_name: 'Dr. Hendra Wijaya, M.Pd.',
    principal_nip: '197504122000031004',
    academic_year: '2026/2027',
    semester: 'Ganjil',
    logo_data: '',
    updated_at: new Date().toISOString()
  };
}

function defaultSettings() {
  return {
    id: 1,
    jam_masuk: '07:15',
    toleransi_menit: 15,
    jam_pulang: '14:30',
    cooldown_menit: 3,
    suara_scan: 1,
    auto_focus_kiosk: 1,
    tema_kartu: 'cosmic',
    operator_name: 'Ankit Pratama',
    updated_at: new Date().toISOString()
  };
}

function buildSeedState() {
  const nowIso = new Date().toISOString();
  const sample = [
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

  const students = sample.map((s, idx) => ({
    id: idx + 1,
    ...s,
    qr_token: `ABS-${s.nisn}-DEMO${String(idx + 1).padStart(2, '0')}`,
    status: 'aktif',
    photo_color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
    created_at: nowIso,
    updated_at: nowIso
  }));

  const attendance_logs = [];
  let logId = 1;
  const today = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const dateStr = localDate(d);
    const isToday = offset === 0;

    students.forEach((stu, idx) => {
      if (isToday && (idx === 1 || idx === 15)) return;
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

      attendance_logs.push({
        id: logId++,
        student_id: stu.id,
        date: dateStr,
        check_in_time: checkIn,
        check_out_time: checkOut,
        status,
        scan_method: checkIn ? 'qr' : 'manual',
        notes,
        created_at: nowIso,
        updated_at: nowIso
      });
    });
  }

  return {
    nextStudentId: students.length + 1,
    nextLogId: logId,
    nextAuditId: 2,
    school_profile: defaultSchool(),
    settings: defaultSettings(),
    students,
    attendance_logs,
    audit_logs: [{ id: 1, action: 'INIT_DEMO', detail: 'Inisialisasi data demo browser', created_at: nowIso }]
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore corrupted storage
  }
  const seeded = buildSeedState();
  saveDb(seeded);
  return seeded;
}

function saveDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function audit(db, action, detail = '') {
  db.audit_logs.unshift({
    id: db.nextAuditId++,
    action,
    detail,
    created_at: new Date().toISOString()
  });
  db.audit_logs = db.audit_logs.slice(0, 50);
}

export const localBackend = {
  getSchool: async () => loadDb().school_profile,

  updateSchool: async (payload) => {
    const db = loadDb();
    const name = String(payload.name ?? db.school_profile.name).trim();
    if (!name) throw new Error('Nama sekolah wajib diisi.');
    db.school_profile = { ...db.school_profile, ...payload, name, updated_at: new Date().toISOString() };
    audit(db, 'UPDATE_SCHOOL', `Memperbarui profil sekolah: ${name}`);
    saveDb(db);
    return db.school_profile;
  },

  getSettings: async () => loadDb().settings,

  updateSettings: async (payload) => {
    const db = loadDb();
    const jamMasuk = String(payload.jam_masuk ?? db.settings.jam_masuk).trim();
    const jamPulang = String(payload.jam_pulang ?? db.settings.jam_pulang).trim();
    if (!/^\d{2}:\d{2}$/.test(jamMasuk) || !/^\d{2}:\d{2}$/.test(jamPulang)) {
      throw new Error('Format jam masuk/pulang harus HH:MM.');
    }
    db.settings = {
      ...db.settings,
      jam_masuk: jamMasuk,
      jam_pulang: jamPulang,
      toleransi_menit: Math.round(Number(payload.toleransi_menit ?? db.settings.toleransi_menit)),
      cooldown_menit: Math.round(Number(payload.cooldown_menit ?? db.settings.cooldown_menit)),
      suara_scan: payload.suara_scan !== undefined ? (payload.suara_scan ? 1 : 0) : db.settings.suara_scan,
      auto_focus_kiosk: payload.auto_focus_kiosk !== undefined ? (payload.auto_focus_kiosk ? 1 : 0) : db.settings.auto_focus_kiosk,
      tema_kartu: payload.tema_kartu === 'official' ? 'official' : 'cosmic',
      operator_name: String(payload.operator_name ?? db.settings.operator_name).trim() || 'Operator Sekolah',
      updated_at: new Date().toISOString()
    };
    audit(db, 'UPDATE_SETTINGS', `Jam masuk ${jamMasuk}, toleransi ${db.settings.toleransi_menit}m`);
    saveDb(db);
    return db.settings;
  },

  listStudents: async ({ search = '', class_name = '', status = '' } = {}) => {
    const db = loadDb();
    const classes = [...new Set(db.students.map((s) => s.class_name))].sort();
    const q = search.trim().toLowerCase();
    const students = db.students.filter((s) => {
      if (class_name && class_name !== 'ALL' && s.class_name !== class_name) return false;
      if (status && status !== 'ALL' && s.status !== status) return false;
      if (q) {
        const hay = `${s.name} ${s.nis} ${s.nisn} ${s.class_name} ${s.qr_token}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.class_name.localeCompare(b.class_name) || a.name.localeCompare(b.name));
    return { students, classes };
  },

  createStudent: async (payload) => {
    const db = loadDb();
    const nis = String(payload.nis ?? '').trim();
    const nisn = String(payload.nisn ?? '').trim();
    const name = String(payload.name ?? '').trim();
    const className = String(payload.class_name ?? '').trim();
    if (!nis || !nisn || !name || !className) throw new Error('NIS, NISN, Nama Lengkap, dan Kelas wajib diisi.');
    if (db.students.some((s) => s.nis === nis || s.nisn === nisn)) throw new Error('NIS atau NISN sudah terdaftar.');

    const nowIso = new Date().toISOString();
    const student = {
      id: db.nextStudentId++,
      nis,
      nisn,
      name,
      class_name: className,
      gender: payload.gender === 'P' ? 'P' : 'L',
      parent_phone: String(payload.parent_phone ?? '').trim(),
      address: String(payload.address ?? '').trim(),
      qr_token: String(payload.qr_token || genToken(nisn)).trim(),
      status: payload.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      photo_color: AVATAR_COLORS[db.students.length % AVATAR_COLORS.length],
      created_at: nowIso,
      updated_at: nowIso
    };
    db.students.push(student);
    audit(db, 'CREATE_STUDENT', `Menambahkan siswa ${name} (${nisn})`);
    saveDb(db);
    return student;
  },

  updateStudent: async (id, payload) => {
    const db = loadDb();
    const idx = db.students.findIndex((s) => s.id === Number(id));
    if (idx === -1) throw new Error('Siswa tidak ditemukan.');
    const cur = db.students[idx];
    const nis = String(payload.nis ?? cur.nis).trim();
    const nisn = String(payload.nisn ?? cur.nisn).trim();
    const name = String(payload.name ?? cur.name).trim();
    const className = String(payload.class_name ?? cur.class_name).trim();
    if (!nis || !nisn || !name || !className) throw new Error('NIS, NISN, Nama Lengkap, dan Kelas wajib diisi.');
    if (db.students.some((s) => (s.nis === nis || s.nisn === nisn) && s.id !== cur.id)) {
      throw new Error('NIS atau NISN sudah digunakan oleh siswa lain.');
    }

    db.students[idx] = {
      ...cur,
      nis,
      nisn,
      name,
      class_name: className,
      gender: payload.gender === 'P' ? 'P' : payload.gender === 'L' ? 'L' : cur.gender,
      parent_phone: String(payload.parent_phone ?? cur.parent_phone).trim(),
      address: String(payload.address ?? cur.address).trim(),
      status: payload.status === 'nonaktif' ? 'nonaktif' : payload.status === 'aktif' ? 'aktif' : cur.status,
      qr_token: payload.regenerate_qr ? genToken(nisn) : cur.qr_token,
      updated_at: new Date().toISOString()
    };
    audit(db, 'UPDATE_STUDENT', `Memperbarui siswa ${name} (${nisn})`);
    saveDb(db);
    return db.students[idx];
  },

  deleteStudent: async (id) => {
    const db = loadDb();
    const stu = db.students.find((s) => s.id === Number(id));
    if (!stu) throw new Error('Siswa tidak ditemukan.');
    db.students = db.students.filter((s) => s.id !== stu.id);
    db.attendance_logs = db.attendance_logs.filter((a) => a.student_id !== stu.id);
    audit(db, 'DELETE_STUDENT', `Menghapus siswa ${stu.name} (${stu.nisn})`);
    saveDb(db);
    return { deleted: true, id: stu.id };
  },

  importStudents: async (rows) => {
    const db = loadDb();
    let inserted = 0;
    let skipped = 0;
    const nowIso = new Date().toISOString();
    for (const r of rows) {
      const nis = String(r.nis ?? '').trim();
      const nisn = String(r.nisn ?? '').trim();
      const name = String(r.name ?? '').trim();
      const className = String(r.class_name ?? '').trim();
      if (!nis || !nisn || !name || !className || db.students.some((s) => s.nis === nis || s.nisn === nisn)) {
        skipped++;
        continue;
      }
      db.students.push({
        id: db.nextStudentId++,
        nis,
        nisn,
        name,
        class_name: className,
        gender: String(r.gender ?? 'L').toUpperCase() === 'P' ? 'P' : 'L',
        parent_phone: String(r.parent_phone ?? '').trim(),
        address: String(r.address ?? '').trim(),
        qr_token: genToken(nisn),
        status: 'aktif',
        photo_color: AVATAR_COLORS[(db.students.length + inserted) % AVATAR_COLORS.length],
        created_at: nowIso,
        updated_at: nowIso
      });
      inserted++;
    }
    audit(db, 'IMPORT_STUDENTS', `Import ${inserted} siswa berhasil, ${skipped} dilewati`);
    saveDb(db);
    return { inserted, skipped, errors: [] };
  },

  scanAttendance: async (payload) => {
    const db = loadDb();
    const rawCode = String(payload.code ?? '').trim();
    if (!rawCode) throw new Error('Kode QR, NIS, atau NISN tidak boleh kosong.');
    const student = db.students.find((s) => s.qr_token === rawCode || s.nisn === rawCode || s.nis === rawCode);
    if (!student) throw new Error(`Kartu atau identitas "${rawCode}" tidak dikenali.`);
    if (student.status !== 'aktif') throw new Error(`Siswa ${student.name} berstatus nonaktif.`);

    const now = new Date();
    const dateStr = localDate(now);
    const timeStr = localTime(now);
    const nowIso = now.toISOString();
    const mode = payload.mode || 'auto';
    const existing = db.attendance_logs.find((a) => a.student_id === student.id && a.date === dateStr);

    if (!existing) {
      if (mode === 'out') throw new Error(`${student.name} belum melakukan absen masuk hari ini.`);
      const limitMins = toMinutes(db.settings.jam_masuk) + Number(db.settings.toleransi_menit);
      const status = toMinutes(timeStr) > limitMins ? 'Terlambat' : 'Hadir';
      const log = {
        id: db.nextLogId++,
        student_id: student.id,
        date: dateStr,
        check_in_time: timeStr,
        check_out_time: null,
        status,
        scan_method: payload.method || 'qr',
        notes: status === 'Terlambat' ? `Melewati batas ${db.settings.jam_masuk} (+${db.settings.toleransi_menit}m)` : 'Tepat waktu',
        created_at: nowIso,
        updated_at: nowIso
      };
      db.attendance_logs.push(log);
      saveDb(db);
      return { action: 'check_in', message: `${student.name} berhasil absen masuk (${status})`, student, log };
    }

    if (mode === 'in') throw new Error(`${student.name} sudah tercatat absen masuk hari ini.`);
    if (existing.check_out_time) throw new Error(`${student.name} sudah melakukan absen masuk & pulang hari ini.`);

    if (existing.check_in_time && db.settings.cooldown_menit > 0) {
      const diff = toMinutes(timeStr) - toMinutes(existing.check_in_time);
      if (diff >= 0 && diff < db.settings.cooldown_menit) {
        throw new Error(`${student.name} baru saja scan masuk pukul ${existing.check_in_time}. Tunggu ${db.settings.cooldown_menit} menit untuk scan pulang.`);
      }
    }

    existing.check_out_time = timeStr;
    existing.updated_at = nowIso;
    saveDb(db);
    return { action: 'check_out', message: `${student.name} berhasil absen pulang pukul ${timeStr}`, student, log: existing };
  },

  recordManualAttendance: async (payload) => {
    const db = loadDb();
    const student = db.students.find((s) => s.id === Number(payload.student_id));
    if (!student || !VALID_STATUSES.includes(payload.status)) {
      throw new Error('Siswa dan status kehadiran valid wajib dipilih.');
    }
    const date = String(payload.date || localDate()).trim();
    const nowIso = new Date().toISOString();
    let existing = db.attendance_logs.find((a) => a.student_id === student.id && a.date === date);
    const ci = (payload.status === 'Hadir' || payload.status === 'Terlambat')
      ? (payload.check_in_time || existing?.check_in_time || localTime())
      : null;
    const co = (payload.status === 'Hadir' || payload.status === 'Terlambat')
      ? (payload.check_out_time || existing?.check_out_time || null)
      : null;

    if (existing) {
      existing.status = payload.status;
      existing.check_in_time = ci;
      existing.check_out_time = co;
      existing.scan_method = 'manual';
      existing.notes = String(payload.notes || '').trim();
      existing.updated_at = nowIso;
    } else {
      existing = {
        id: db.nextLogId++,
        student_id: student.id,
        date,
        check_in_time: ci,
        check_out_time: co,
        status: payload.status,
        scan_method: 'manual',
        notes: String(payload.notes || '').trim(),
        created_at: nowIso,
        updated_at: nowIso
      };
      db.attendance_logs.push(existing);
    }
    saveDb(db);
    return existing;
  },

  deleteAttendance: async (id) => {
    const db = loadDb();
    db.attendance_logs = db.attendance_logs.filter((a) => a.id !== Number(id));
    saveDb(db);
    return { deleted: true, id: Number(id) };
  },

  getRekap: async ({ date_from = '', date_to = '', class_name = '', status = '', search = '' } = {}) => {
    const db = loadDb();
    const today = localDate();
    const from = date_from.trim() || today;
    const to = date_to.trim() || today;
    const q = search.trim().toLowerCase();
    const studentMap = new Map(db.students.map((s) => [s.id, s]));

    const records = db.attendance_logs
      .map((a) => {
        const s = studentMap.get(a.student_id);
        if (!s) return null;
        return {
          ...a,
          nis: s.nis,
          nisn: s.nisn,
          name: s.name,
          class_name: s.class_name,
          gender: s.gender,
          photo_color: s.photo_color
        };
      })
      .filter((r) => {
        if (!r) return false;
        if (r.date < from || r.date > to) return false;
        if (class_name && class_name !== 'ALL' && r.class_name !== class_name) return false;
        if (status && status !== 'ALL' && r.status !== status) return false;
        if (q && !`${r.name} ${r.nis} ${r.nisn}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || (a.check_in_time || '99:99:99').localeCompare(b.check_in_time || '99:99:99'));

    const summary = { total: records.length, Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpha: 0 };
    records.forEach((r) => { if (summary[r.status] !== undefined) summary[r.status]++; });
    summary.attendanceRate = summary.total > 0 ? Math.round(((summary.Hadir + summary.Terlambat) / summary.total) * 100) : 0;
    return { records, summary, filters: { dateFrom: from, dateTo: to, className: class_name, status, search } };
  },

  getDashboard: async (days = 7) => {
    const db = loadDb();
    const today = localDate();
    const activeStudents = db.students.filter((s) => s.status === 'aktif');
    const studentMap = new Map(db.students.map((s) => [s.id, s]));
    const todayLogs = db.attendance_logs
      .filter((a) => a.date === today)
      .map((a) => {
        const s = studentMap.get(a.student_id);
        return s ? { ...a, name: s.name, nisn: s.nisn, class_name: s.class_name, photo_color: s.photo_color } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

    const counts = { Hadir: 0, Terlambat: 0, Izin: 0, Sakit: 0, Alpha: 0 };
    todayLogs.forEach((l) => { if (counts[l.status] !== undefined) counts[l.status]++; });
    const presentToday = counts.Hadir + counts.Terlambat;
    const totalStudents = activeStudents.length;
    const belumAbsen = Math.max(0, totalStudents - todayLogs.length);

    const trendDays = Math.min(Math.max(Number(days) || 7, 5), 30);
    const trend = [];
    const base = new Date();
    for (let i = trendDays - 1; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const ds = localDate(d);
      const dayLogs = db.attendance_logs.filter((a) => a.date === ds);
      trend.push({
        date: ds,
        label: ds.slice(5),
        hadir: dayLogs.filter((a) => a.status === 'Hadir').length,
        terlambat: dayLogs.filter((a) => a.status === 'Terlambat').length,
        izinSakit: dayLogs.filter((a) => a.status === 'Izin' || a.status === 'Sakit').length,
        alpha: dayLogs.filter((a) => a.status === 'Alpha').length
      });
    }

    const classes = [...new Set(activeStudents.map((s) => s.class_name))].sort();
    const classBreakdown = classes.map((cn) => {
      const clsStudents = activeStudents.filter((s) => s.class_name === cn);
      const clsLogs = todayLogs.filter((l) => l.class_name === cn);
      return {
        class_name: cn,
        total_siswa: clsStudents.length,
        hadir: clsLogs.filter((l) => l.status === 'Hadir' || l.status === 'Terlambat').length,
        terlambat: clsLogs.filter((l) => l.status === 'Terlambat').length,
        alpha: clsLogs.filter((l) => l.status === 'Alpha').length
      };
    });

    const startWin = trend[0]?.date || today;
    const anomalies = activeStudents
      .map((s) => {
        const logs = db.attendance_logs.filter((a) => a.student_id === s.id && a.date >= startWin && a.date <= today);
        return {
          id: s.id,
          name: s.name,
          nisn: s.nisn,
          class_name: s.class_name,
          alpha_count: logs.filter((l) => l.status === 'Alpha').length,
          late_count: logs.filter((l) => l.status === 'Terlambat').length
        };
      })
      .filter((a) => a.alpha_count >= 2 || a.late_count >= 2)
      .sort((a, b) => b.alpha_count - a.alpha_count || b.late_count - a.late_count)
      .slice(0, 5);

    const insights = [];
    if (anomalies.length > 0) {
      insights.push(`${anomalies[0].name} (${anomalies[0].class_name}) tercatat ${anomalies[0].alpha_count}x Alpha dan ${anomalies[0].late_count}x Terlambat dalam ${trendDays} hari terakhir.`);
    }
    insights.push(belumAbsen > 0 ? `${belumAbsen} siswa aktif belum melakukan scan absensi hari ini.` : 'Seluruh siswa aktif telah tercatat status kehadirannya hari ini.');
    if (classBreakdown.length > 0) {
      const best = [...classBreakdown].sort((a, b) => (b.hadir / (b.total_siswa || 1)) - (a.hadir / (a.total_siswa || 1)))[0];
      const pct = best.total_siswa ? Math.round((best.hadir / best.total_siswa) * 100) : 0;
      insights.push(`Kelas ${best.class_name} mencatat tingkat kehadiran tertinggi hari ini (${pct}%).`);
    }

    return {
      date: today,
      kpis: {
        totalStudents,
        totalAllStudents: db.students.length,
        presentToday,
        hadirCount: counts.Hadir,
        terlambatCount: counts.Terlambat,
        izinSakitCount: counts.Izin + counts.Sakit,
        alphaCount: counts.Alpha,
        belumAbsen,
        attendanceRate: totalStudents ? Math.round((presentToday / totalStudents) * 100) : 0,
        onTimeRate: presentToday ? Math.round((counts.Hadir / presentToday) * 100) : 0,
        permitRate: totalStudents ? Math.round(((counts.Izin + counts.Sakit) / totalStudents) * 100) : 0
      },
      trend,
      classBreakdown,
      anomalies,
      insights,
      recentScans: todayLogs.slice(0, 8)
    };
  },

  exportBackup: async () => {
    const db = loadDb();
    return {
      exported_at: new Date().toISOString(),
      school_profile: db.school_profile,
      settings: db.settings,
      students: db.students,
      attendance_logs: db.attendance_logs
    };
  },

  restoreBackup: async (backup) => {
    if (!backup || !Array.isArray(backup.students) || !Array.isArray(backup.attendance_logs)) {
      throw new Error('Format file backup JSON tidak valid.');
    }
    const db = loadDb();
    if (backup.school_profile) db.school_profile = { ...db.school_profile, ...backup.school_profile };
    if (backup.settings) db.settings = { ...db.settings, ...backup.settings };
    db.students = backup.students;
    db.attendance_logs = backup.attendance_logs;
    db.nextStudentId = Math.max(1, ...db.students.map((s) => Number(s.id) || 0)) + 1;
    db.nextLogId = Math.max(1, ...db.attendance_logs.map((a) => Number(a.id) || 0)) + 1;
    audit(db, 'RESTORE_BACKUP', `Pulihkan ${db.students.length} siswa dan ${db.attendance_logs.length} log`);
    saveDb(db);
    return { restored: true, students: db.students.length, logs: db.attendance_logs.length };
  },

  getResetOverview: async () => {
    const db = loadDb();
    const today = localDate();
    return {
      todayLogs: db.attendance_logs.filter((a) => a.date === today).length,
      totalLogs: db.attendance_logs.length,
      totalStudents: db.students.length,
      recentAudits: db.audit_logs.slice(0, 8)
    };
  },

  executeReset: async ({ scope, confirmText }) => {
    if (String(confirmText ?? '').trim().toUpperCase() !== 'RESET') {
      throw new Error('Ketik kata konfirmasi "RESET" untuk melanjutkan.');
    }
    let db = loadDb();
    const today = localDate();
    let affected = 0;

    if (scope === 'attendance_today') {
      const before = db.attendance_logs.length;
      db.attendance_logs = db.attendance_logs.filter((a) => a.date !== today);
      affected = before - db.attendance_logs.length;
      audit(db, 'RESET_TODAY', `Menghapus ${affected} log absensi tanggal ${today}`);
    } else if (scope === 'attendance_all') {
      affected = db.attendance_logs.length;
      db.attendance_logs = [];
      audit(db, 'RESET_ALL_ATTENDANCE', `Menghapus seluruh ${affected} log absensi`);
    } else if (scope === 'students_all') {
      affected = db.students.length;
      db.students = [];
      db.attendance_logs = [];
      audit(db, 'RESET_STUDENTS', `Menghapus ${affected} data siswa beserta log terkait`);
    } else if (scope === 'demo_seed') {
      db = buildSeedState();
      affected = db.students.length;
    } else {
      throw new Error('Scope reset tidak dikenali.');
    }

    saveDb(db);
    return { scope, affected, overview: await localBackend.getResetOverview() };
  }
};
