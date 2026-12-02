import { api, detectBackendMode, esc, getBackendMode, getCustomApiBase, setCustomApiBase } from '../api.js';

export async function renderSettingsView(ctx) {
  const settings = await api.getSettings();
  const customApiBase = getCustomApiBase();
  const { mode } = getBackendMode();

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Pengaturan Sistem</h1>
        <p class="page-desc">Atur jam masuk, toleransi keterlambatan, preferensi scanner kiosk, serta cadangan data JSON.</p>
      </div>
    </div>

    <div class="form-grid">
      <div class="card glass-panel full" style="grid-column:1 / -1">
        <form id="settingsForm" class="form-grid">
          <div class="form-field">
            <label class="form-label">Jam Masuk Standar (HH:MM)</label>
            <input class="input" type="time" name="jam_masuk" value="${esc(settings.jam_masuk)}" required />
          </div>

          <div class="form-field">
            <label class="form-label">Batas Toleransi Terlambat (Menit)</label>
            <input class="input" type="number" min="0" max="180" name="toleransi_menit" value="${esc(settings.toleransi_menit)}" required />
          </div>

          <div class="form-field">
            <label class="form-label">Jam Pulang Standar (HH:MM)</label>
            <input class="input" type="time" name="jam_pulang" value="${esc(settings.jam_pulang)}" required />
          </div>

          <div class="form-field">
            <label class="form-label">Jeda Cooldown Scan Ulang (Menit)</label>
            <input class="input" type="number" min="0" max="120" name="cooldown_menit" value="${esc(settings.cooldown_menit)}" required />
          </div>

          <div class="form-field">
            <label class="form-label">Nama Operator Aktif</label>
            <input class="input" name="operator_name" value="${esc(settings.operator_name)}" required />
          </div>

          <div class="form-field">
            <label class="form-label">Tema Default Cetak Kartu</label>
            <select class="select" name="tema_kartu">
              <option value="cosmic" ${settings.tema_kartu === 'cosmic' ? 'selected' : ''}>Futuristik Cosmic</option>
              <option value="official" ${settings.tema_kartu === 'official' ? 'selected' : ''}>Resmi Cerah</option>
            </select>
          </div>

          <div class="form-field full" style="gap:10px">
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer">
              <input type="checkbox" name="suara_scan" value="1" ${settings.suara_scan ? 'checked' : ''} />
              <span>Aktifkan efek suara notifikasi saat scan QR berhasil/ditolak</span>
            </label>
            <label style="display:flex;align-items:center;gap:10px;cursor:pointer">
              <input type="checkbox" name="auto_focus_kiosk" value="1" ${settings.auto_focus_kiosk ? 'checked' : ''} />
              <span>Auto-focus kolom scanner USB pada halaman Scan Absen (Mode Kiosk)</span>
            </label>
          </div>

          <div class="form-field full" style="flex-direction:row;justify-content:flex-end">
            <button type="submit" class="btn btn-primary btn-glow">💾 Simpan Pengaturan</button>
          </div>
        </form>
      </div>

      <div class="card glass-panel">
        <h2 class="card-title">⬇ Cadangkan Database (Backup)</h2>
        <p class="card-subtitle" style="margin:8px 0 14px">Unduh seluruh data sekolah, siswa, pengaturan, dan riwayat absensi dalam satu file JSON.</p>
        <button class="btn btn-cyan" id="btnDownloadBackup">Unduh Backup JSON</button>
      </div>

      <div class="card glass-panel">
        <h2 class="card-title">⬆ Pulihkan Database (Restore)</h2>
        <p class="card-subtitle" style="margin:8px 0 14px">Unggah file backup JSON untuk memulihkan kondisi data sebelumnya.</p>
        <div class="toolbar">
          <input type="file" id="restoreFileInput" accept=".json,application/json" class="input" style="flex:1;padding:7px 10px" />
          <button class="btn btn-primary" id="btnRestoreBackup">Pulihkan</button>
        </div>
      </div>

      <div class="card glass-panel full" style="grid-column:1 / -1">
        <h2 class="card-title">🌐 Koneksi Backend API (Mode GitHub Pages / Server Terpisah)</h2>
        <p class="card-subtitle" style="margin:6px 0 14px">
          Status aktif saat ini: <strong>${mode === 'remote' ? 'Terhubung ke Backend Node.js + SQLite' : 'Mode Statis HTML (Browser LocalStorage)'}</strong>.
          Jika Anda mempublikasikan frontend ini ke GitHub Pages dan menjalankan backend Node.js di server terpisah (Render/Railway/VPS), masukkan URL server backend di bawah. Kosongkan untuk memakai penyimpanan lokal browser.
        </p>
        <div class="toolbar">
          <input type="url" id="apiBaseUrlInput" class="input" style="flex:1;min-width:260px" value="${esc(customApiBase)}" placeholder="https://api-absensi-anda.onrender.com (kosongkan = mode lokal)" />
          <button class="btn btn-primary" id="btnSaveApiBase">Terapkan Koneksi</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      jam_masuk: fd.get('jam_masuk'),
      toleransi_menit: Number(fd.get('toleransi_menit')),
      jam_pulang: fd.get('jam_pulang'),
      cooldown_menit: Number(fd.get('cooldown_menit')),
      operator_name: fd.get('operator_name'),
      tema_kartu: fd.get('tema_kartu'),
      suara_scan: fd.get('suara_scan') === '1',
      auto_focus_kiosk: fd.get('auto_focus_kiosk') === '1'
    };

    try {
      const updated = await api.updateSettings(payload);
      ctx.setOperatorName(updated.operator_name);
      ctx.toast('Pengaturan sistem berhasil disimpan.', 'success');
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });

  document.getElementById('btnDownloadBackup')?.addEventListener('click', async () => {
    try {
      await api.downloadBackup();
      ctx.toast('Backup JSON berhasil diunduh.', 'success');
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });

  document.getElementById('btnSaveApiBase')?.addEventListener('click', async () => {
    const val = document.getElementById('apiBaseUrlInput')?.value || '';
    setCustomApiBase(val);
    const detected = await detectBackendMode();
    ctx.refreshBackendBadge?.();
    if (val && detected !== 'remote') {
      ctx.toast('Server backend tidak merespons /api/health, kembali ke Mode Statis LocalStorage.', 'error');
    } else {
      ctx.toast(
        detected === 'remote' ? 'Berhasil terhubung ke Backend Node.js + SQLite.' : 'Berjalan dalam Mode Statis LocalStorage.',
        'success'
      );
    }
    renderSettingsView(ctx);
  });

  document.getElementById('btnRestoreBackup')?.addEventListener('click', async () => {
    const file = document.getElementById('restoreFileInput')?.files?.[0];
    if (!file) {
      ctx.toast('Pilih file backup JSON terlebih dahulu.', 'error');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.restoreBackup(parsed);
      const [school, sett] = await Promise.all([api.getSchool(), api.getSettings()]);
      ctx.setSchool(school);
      ctx.setOperatorName(sett.operator_name);
      ctx.toast(`Restore berhasil: ${res.students} siswa dan ${res.logs} log dipulihkan.`, 'success');
    } catch (err) {
      ctx.toast(`Restore gagal: ${err.message}`, 'error');
    }
  });
}
