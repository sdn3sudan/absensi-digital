import test from 'node:test';
import assert from 'node:assert/strict';

// Minimal localStorage shim for testing browser static mode in Node
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};

const { localBackend } = await import('../public/js/localBackend.js');

test('Static HTML mode (localBackend) handles full 8-menu lifecycle', async () => {
  localStorage.clear();

  const dash = await localBackend.getDashboard(7);
  assert.equal(dash.kpis.totalStudents, 16);
  assert.equal(dash.trend.length, 7);

  const updatedSchool = await localBackend.updateSchool({ name: 'SMK Digital Nusantara' });
  assert.equal(updatedSchool.name, 'SMK Digital Nusantara');

  const createdStu = await localBackend.createStudent({
    nis: '26777',
    nisn: '0097777777',
    name: 'Nadia Putri',
    class_name: 'XI-RPL-1',
    gender: 'P'
  });
  assert.equal(createdStu.name, 'Nadia Putri');

  await localBackend.updateSettings({ jam_masuk: '07:00', toleransi_menit: 15, cooldown_menit: 0 });
  const scanIn = await localBackend.scanAttendance({ code: createdStu.qr_token, mode: 'in' });
  assert.equal(scanIn.action, 'check_in');

  const scanOut = await localBackend.scanAttendance({ code: createdStu.qr_token, mode: 'out' });
  assert.equal(scanOut.action, 'check_out');

  const rekap = await localBackend.getRekap({ search: 'Nadia' });
  assert.equal(rekap.records.length, 1);

  const backup = await localBackend.exportBackup();
  assert.equal(backup.students.length, 17);

  await assert.rejects(
    () => localBackend.executeReset({ scope: 'attendance_today', confirmText: 'SALAH' }),
    /RESET/
  );

  const resetRes = await localBackend.executeReset({ scope: 'demo_seed', confirmText: 'RESET' });
  assert.equal(resetRes.overview.totalStudents, 16);
});
