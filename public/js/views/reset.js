import { api, esc } from '../api.js';

const RESET_SCOPES = [
  {
    scope: 'attendance_today',
    title: 'Reset Absensi Hari Ini',
    desc: 'Menghapus seluruh catatan kehadiran untuk tanggal hari ini saja. Data siswa dan riwayat hari sebelumnya tetap aman.',
    btnLabel: 'Reset Hari Ini'
  },
  {
    scope: 'attendance_all',
    title: 'Reset Seluruh Riwayat Absensi',
    desc: 'Mengosongkan seluruh tabel log presensi (cocok untuk pergantian semester baru). Data siswa & sekolah tidak dihapus.',
    btnLabel: 'Kosongkan Log Absen'
  },
  {
    scope: 'students_all',
    title: 'Reset Data Siswa',
    desc: 'Menghapus seluruh data siswa beserta seluruh riwayat absensi terkait. Pastikan Anda sudah membuat cadangan JSON.',
    btnLabel: 'Hapus Semua Siswa'
  },
  {
    scope: 'demo_seed',
    title: 'Reset Pabrik & Muat Data Demo',
    desc: 'Mengembalikan profil sekolah, pengaturan, 16 siswa contoh, dan data riwayat absensi demo awal.',
    btnLabel: 'Pulihkan Data Demo'
  }
];

export async function renderResetView(ctx) {
  const overview = await api.getResetOverview();

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Reset Data Sistem</h1>
        <p class="page-desc">Zona pembersihan data terproteksi. Setiap tindakan memerlukan konfirmasi eksplisit dan dicatat ke log audit.</p>
      </div>
    </div>

    <div class="summary-pills">
      <div class="summary-pill">Absensi Hari Ini: <strong>${overview.todayLogs}</strong></div>
      <div class="summary-pill">Total Log Absensi: <strong>${overview.totalLogs}</strong></div>
      <div class="summary-pill">Total Siswa Terdaftar: <strong>${overview.totalStudents}</strong></div>
    </div>

    <div class="form-grid" style="margin-bottom:18px">
      ${RESET_SCOPES.map((item) => `
        <div class="card glass-panel danger-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
          <div>
            <h2 class="card-title" style="color:#fda4af">${esc(item.title)}</h2>
            <p class="card-subtitle" style="margin-top:6px;color:#e2c6d4">${esc(item.desc)}</p>
          </div>
          <div style="display:flex;justify-content:flex-end">
            <button class="btn btn-danger" data-reset-scope="${esc(item.scope)}">${esc(item.btnLabel)}</button>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="card glass-panel">
      <div class="card-header">
        <div>
          <h2 class="card-title">Riwayat Audit Terakhir</h2>
          <p class="card-subtitle">Jejak perubahan penting &amp; operasi reset</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Waktu (UTC)</th>
              <th>Aksi</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            ${overview.recentAudits.length
              ? overview.recentAudits.map((a) => `
                  <tr>
                    <td>${esc(a.created_at)}</td>
                    <td><code style="color:var(--cyan)">${esc(a.action)}</code></td>
                    <td>${esc(a.detail)}</td>
                  </tr>
                `).join('')
              : '<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">Belum ada catatan audit.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  ctx.container.querySelectorAll('[data-reset-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = RESET_SCOPES.find((r) => r.scope === btn.dataset.resetScope);
      if (!target) return;

      ctx.openModal(`Konfirmasi: ${target.title}`, `
        <form id="confirmResetForm" style="display:flex;flex-direction:column;gap:14px">
          <p style="margin:0;color:#fda4af">${esc(target.desc)}</p>
          <div class="form-field">
            <label class="form-label">Ketik kata <strong>RESET</strong> untuk mengonfirmasi tindakan ini:</label>
            <input class="input" id="resetConfirmInput" placeholder="RESET" autocomplete="off" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" id="cancelResetBtn">Batal</button>
            <button type="submit" class="btn btn-danger">Jalankan Reset</button>
          </div>
        </form>
      `);

      document.getElementById('cancelResetBtn')?.addEventListener('click', () => ctx.closeModal());
      document.getElementById('confirmResetForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const confirmText = document.getElementById('resetConfirmInput').value;
        try {
          await api.executeReset({ scope: target.scope, confirmText });
          const updatedSchool = await api.getSchool();
          ctx.setSchool(updatedSchool);
          ctx.toast(`${target.title} berhasil dijalankan.`, 'success');
          ctx.closeModal();
          renderResetView(ctx);
        } catch (err) {
          ctx.toast(err.message, 'error');
        }
      });
    });
  });
}
