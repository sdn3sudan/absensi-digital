import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer } from '../src/server.js';
import { toLocalDateString } from '../src/db/database.js';

async function startTestServer() {
  const { server, db, service } = createAppServer({ dbPath: ':memory:' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    db,
    service,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

test('Dashboard, School Profile, and Settings endpoints return seeded state', async () => {
  const ctx = await startTestServer();
  try {
    const dashRes = await fetch(`${ctx.baseUrl}/api/dashboard?days=7`);
    assert.equal(dashRes.status, 200);
    const dashJson = await dashRes.json();
    assert.equal(dashJson.ok, true);
    assert.equal(dashJson.data.kpis.totalStudents, 16);
    assert.equal(dashJson.data.trend.length, 7);

    const schPut = await fetch(`${ctx.baseUrl}/api/school`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'SMA Harapan Bangsa', npsn: '20201122' })
    });
    assert.equal(schPut.status, 200);
    const schJson = await schPut.json();
    assert.equal(schJson.data.name, 'SMA Harapan Bangsa');
    assert.equal(schJson.data.npsn, '20201122');

    const setPut = await fetch(`${ctx.baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jam_masuk: '07:00', toleransi_menit: 10, cooldown_menit: 0 })
    });
    assert.equal(setPut.status, 200);
    const setJson = await setPut.json();
    assert.equal(setJson.data.jam_masuk, '07:00');
    assert.equal(setJson.data.toleransi_menit, 10);
  } finally {
    await ctx.close();
  }
});

test('Students CRUD, CSV Bulk Import, and QR SVG generation', async () => {
  const ctx = await startTestServer();
  try {
    const createRes = await fetch(`${ctx.baseUrl}/api/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nis: '26999',
        nisn: '0099999999',
        name: 'Zaki Firmansyah',
        class_name: 'XI-IPS-1',
        gender: 'L'
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).data;
    assert.equal(created.name, 'Zaki Firmansyah');
    assert.ok(created.qr_token.startsWith('ABS-0099999999-'));

    const qrRes = await fetch(`${ctx.baseUrl}/api/qr?text=${encodeURIComponent(created.qr_token)}`);
    assert.equal(qrRes.status, 200);
    assert.match(qrRes.headers.get('content-type'), /image\/svg\+xml/);
    const svg = await qrRes.text();
    assert.match(svg, /<svg/);

    const impRes = await fetch(`${ctx.baseUrl}/api/students/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rows: [
          { nis: '26801', nisn: '0098880001', name: 'Rina Kusuma', class_name: 'X-C', gender: 'P' },
          { nis: '26999', nisn: '0099999999', name: 'Duplicate', class_name: 'X-C' }
        ]
      })
    });
    const impJson = (await impRes.json()).data;
    assert.equal(impJson.inserted, 1);
    assert.equal(impJson.skipped, 1);
  } finally {
    await ctx.close();
  }
});

test('Scan Absen check-in, late detection, cooldown, check-out, and Rekap CSV export', async () => {
  const ctx = await startTestServer();
  try {
    // Configure strict morning cutoff 07:00 + 10m tolerance, 5m cooldown
    ctx.service.updateSettings({ jam_masuk: '07:00', toleransi_menit: 10, cooldown_menit: 5 });

    // Student 26002 (Bagas Prakoso) is intentionally left unscanned today in seedDemoData
    const earlyTime = new Date();
    earlyTime.setHours(6, 55, 0, 0);
    const scanIn = ctx.service.scanAttendance({ code: '0091234502', mode: 'auto', now: earlyTime });
    assert.equal(scanIn.action, 'check_in');
    assert.equal(scanIn.log.status, 'Hadir');

    // Immediate second scan within 5m cooldown must throw 429
    const tooSoon = new Date(earlyTime.getTime() + 60_000);
    assert.throws(
      () => ctx.service.scanAttendance({ code: '0091234502', mode: 'auto', now: tooSoon }),
      (err) => err.statusCode === 429
    );

    // After cooldown -> check_out
    const laterTime = new Date();
    laterTime.setHours(14, 35, 0, 0);
    const scanOut = ctx.service.scanAttendance({ code: '0091234502', mode: 'auto', now: laterTime });
    assert.equal(scanOut.action, 'check_out');
    assert.equal(scanOut.log.check_out_time, '14:35:00');

    // Student 26016 (Putra Mahendra) scanning late at 07:25 -> Terlambat
    const lateTime = new Date();
    lateTime.setHours(7, 25, 0, 0);
    const lateScan = ctx.service.scanAttendance({ code: '26016', mode: 'in', now: lateTime });
    assert.equal(lateScan.log.status, 'Terlambat');

    // Verify Rekap API and CSV export
    const today = toLocalDateString();
    const rekapRes = await fetch(`${ctx.baseUrl}/api/attendance/rekap?date_from=${today}&date_to=${today}`);
    const rekapJson = (await rekapRes.json()).data;
    assert.equal(rekapJson.summary.total, 16);

    const csvRes = await fetch(`${ctx.baseUrl}/api/attendance/export?date_from=${today}&date_to=${today}`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.match(csvText, /Bagas Prakoso/);
    assert.match(csvText, /Putra Mahendra/);
  } finally {
    await ctx.close();
  }
});

test('Reset confirmation guard, backup restore, and static UI serving', async () => {
  const ctx = await startTestServer();
  try {
    // Missing confirmation phrase must fail 400
    const badReset = await fetch(`${ctx.baseUrl}/api/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'attendance_today', confirmText: 'NO' })
    });
    assert.equal(badReset.status, 400);

    // Valid reset today
    const okReset = await fetch(`${ctx.baseUrl}/api/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'attendance_today', confirmText: 'RESET' })
    });
    assert.equal(okReset.status, 200);
    const okJson = (await okReset.json()).data;
    assert.equal(okJson.overview.todayLogs, 0);

    // Restore demo seed
    const demoReset = await fetch(`${ctx.baseUrl}/api/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'demo_seed', confirmText: 'RESET' })
    });
    assert.equal(demoReset.status, 200);
    const demoJson = (await demoReset.json()).data;
    assert.equal(demoJson.overview.totalStudents, 16);

    // Verify index.html & jsQR static assets
    const htmlRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /ABSENSI/);
    assert.match(html, /Scan Absen/);
  } finally {
    await ctx.close();
  }
});
