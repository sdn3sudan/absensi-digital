import { api, esc, todayIsoLocal } from '../api.js';

let rekapFilter = {
  date_from: todayIsoLocal(),
  date_to: todayIsoLocal(),
  class_name: 'ALL',
  status: 'ALL',
  search: ''
};

export async function renderRekapView(ctx) {
  const [{ records, summary }, { students, classes }] = await Promise.all([
    api.getRekap(rekapFilter),
    api.listStudents()
  ]);

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Rekap Absensi</h1>
        <p class="page-desc">Filter riwayat kehadiran, input izin/sakit manual, ekspor CSV, dan cetak laporan.</p>
      </div>
      <div class="toolbar">
        <button class="btn" id="btnManualAbsen">✎ Input Absen Manual</button>
        <button class="btn btn-cyan" id="btnExportCsv">⬇ Export CSV</button>
        <button class="btn btn-primary btn-glow" id="btnPrintRekap">🖨 Cetak Laporan</button>
      </div>
    </div>

    <div class="card glass-panel" style="margin-bottom:16px">
      <div class="toolbar">
        <div class="form-field" style="min-width:150px">
          <label class="form-label">Dari Tanggal</label>
          <input type="date" id="rkFrom" class="input" value="${esc(rekapFilter.date_from)}" />
        </div>
        <div class="form-field" style="min-width:150px">
          <label class="form-label">Sampai Tanggal</label>
          <input type="date" id="rkTo" class="input" value="${esc(rekapFilter.date_to)}" />
        </div>
        <div class="form-field" style="min-width:140px">
          <label class="form-label">Kelas</label>
          <select id="rkClass" class="select">
            <option value="ALL">Semua Kelas</option>
            ${classes.map((c) => `<option value="${esc(c)}" ${rekapFilter.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field" style="min-width:140px">
          <label class="form-label">Status</label>
          <select id="rkStatus" class="select">
            <option value="ALL">Semua Status</option>
            ${['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'].map((st) =>
              `<option value="${st}" ${rekapFilter.status === st ? 'selected' : ''}>${st}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-field" style="flex:1;min-width:190px">
          <label class="form-label">Cari Siswa</label>
          <input type="search" id="rkSearch" class="input" placeholder="Nama / NISN..." value="${esc(rekapFilter.search)}" />
        </div>
      </div>
    </div>

    <div class="summary-pills">
      <div class="summary-pill">Total Record: <strong>${summary.total}</strong></div>
      <div class="summary-pill" style="border-color:rgba(16,185,129,0.4)">Hadir: <strong>${summary.Hadir}</strong></div>
      <div class="summary-pill" style="border-color:rgba(245,158,11,0.4)">Terlambat: <strong>${summary.Terlambat}</strong></div>
      <div class="summary-pill" style="border-color:rgba(59,130,246,0.4)">Izin: <strong>${summary.Izin}</strong></div>
      <div class="summary-pill" style="border-color:rgba(139,92,246,0.4)">Sakit: <strong>${summary.Sakit}</strong></div>
      <div class="summary-pill" style="border-color:rgba(244,63,94,0.4)">Alpha: <strong>${summary.Alpha}</strong></div>
      <div class="summary-pill" style="border-color:rgba(34,211,238,0.45)">Kehadiran: <strong>${summary.attendanceRate}%</strong></div>
    </div>

    <div class="card glass-panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Siswa</th>
              <th>Kelas</th>
              <th>Jam Masuk</th>
              <th>Jam Pulang</th>
              <th>Status</th>
              <th>Metode</th>
              <th>Catatan</th>
              <th style="text-align:right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${records.length
              ? records.map((r) => `
                  <tr>
                    <td>${esc(r.date)}</td>
                    <td>
                      <div style="font-weight:700">${esc(r.name)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted)">NISN ${esc(r.nisn)}</div>
                    </td>
                    <td>${esc(r.class_name)}</td>
                    <td>${esc(r.check_in_time || '-')}</td>
                    <td>${esc(r.check_out_time || '-')}</td>
                    <td><span class="badge badge-${esc(r.status.toLowerCase())}">${esc(r.status)}</span></td>
                    <td>${esc(r.scan_method)}</td>
                    <td style="max-width:200px;color:var(--text-secondary)">${esc(r.notes || '-')}</td>
                    <td style="text-align:right;white-space:nowrap">
                      <button class="btn btn-sm" data-edit-att="${r.id}">Ubah</button>
                      <button class="btn btn-sm btn-danger" data-del-att="${r.id}">Hapus</button>
                    </td>
                  </tr>
                `).join('')
              : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:26px">Tidak ada log absensi pada filter ini.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('rkFrom')?.addEventListener('change', (e) => {
    rekapFilter.date_from = e.target.value;
    renderRekapView(ctx);
  });
  document.getElementById('rkTo')?.addEventListener('change', (e) => {
    rekapFilter.date_to = e.target.value;
    renderRekapView(ctx);
  });
  document.getElementById('rkClass')?.addEventListener('change', (e) => {
    rekapFilter.class_name = e.target.value;
    renderRekapView(ctx);
  });
  document.getElementById('rkStatus')?.addEventListener('change', (e) => {
    rekapFilter.status = e.target.value;
    renderRekapView(ctx);
  });
  let timer;
  document.getElementById('rkSearch')?.addEventListener('input', (e) => {
    rekapFilter.search = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => renderRekapView(ctx), 220);
  });

  document.getElementById('btnExportCsv')?.addEventListener('click', async () => {
    try {
      await api.exportRekapCsv(rekapFilter);
      ctx.toast('File rekap-absensi.csv berhasil diunduh.', 'success');
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });

  document.getElementById('btnPrintRekap')?.addEventListener('click', () => {
    const school = ctx.getSchool();
    const printRoot = document.getElementById('printRoot');
    printRoot.innerHTML = `
      <div style="font-family:Arial,sans-serif;color:#0f172a">
        <div style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:14px">
          <h2 style="margin:0">${esc(school?.name || 'Laporan Rekap Absensi')}</h2>
          <p style="margin:4px 0 0;font-size:12px">${esc(school?.address || '')} · Periode ${esc(rekapFilter.date_from)} s.d. ${esc(rekapFilter.date_to)}</p>
        </div>
        <p style="font-size:12px">Hadir: ${summary.Hadir} | Terlambat: ${summary.Terlambat} | Izin: ${summary.Izin} | Sakit: ${summary.Sakit} | Alpha: ${summary.Alpha} | Kehadiran: ${summary.attendanceRate}%</p>
        <table class="print-rekap-table">
          <thead>
            <tr>
              <th>Tanggal</th><th>NISN</th><th>Nama Siswa</th><th>Kelas</th><th>Masuk</th><th>Pulang</th><th>Status</th><th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            ${records.map((r) => `
              <tr>
                <td>${esc(r.date)}</td><td>${esc(r.nisn)}</td><td>${esc(r.name)}</td><td>${esc(r.class_name)}</td>
                <td>${esc(r.check_in_time || '-')}</td><td>${esc(r.check_out_time || '-')}</td><td>${esc(r.status)}</td><td>${esc(r.notes || '')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    window.print();
  });

  document.getElementById('btnManualAbsen')?.addEventListener('click', () => openManualModal(ctx, students, null));
  ctx.container.querySelectorAll('[data-edit-att]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = records.find((r) => r.id === Number(btn.dataset.editAtt));
      if (rec) openManualModal(ctx, students, rec);
    });
  });

  ctx.container.querySelectorAll('[data-del-att]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Hapus log absensi ini?')) return;
      try {
        await api.deleteAttendance(Number(btn.dataset.delAtt));
        ctx.toast('Log absensi dihapus.', 'success');
        renderRekapView(ctx);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    });
  });
}

function openManualModal(ctx, students, record) {
  ctx.openModal(record ? `Ubah Absensi — ${record.name}` : 'Input Absensi Manual', `
    <form id="manualAttForm" class="form-grid">
      <div class="form-field full">
        <label class="form-label">Pilih Siswa *</label>
        <select class="select" name="student_id" ${record ? 'disabled' : ''} required>
          ${students.map((s) => `
            <option value="${s.id}" ${record?.student_id === s.id ? 'selected' : ''}>
              ${esc(s.name)} — ${esc(s.class_name)} (${esc(s.nisn)})
            </option>
          `).join('')}
        </select>
        ${record ? `<input type="hidden" name="student_id" value="${record.student_id}" />` : ''}
      </div>
      <div class="form-field">
        <label class="form-label">Tanggal *</label>
        <input class="input" type="date" name="date" value="${esc(record?.date || rekapFilter.date_from)}" required />
      </div>
      <div class="form-field">
        <label class="form-label">Status *</label>
        <select class="select" name="status" required>
          ${['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'].map((st) =>
            `<option value="${st}" ${record?.status === st ? 'selected' : ''}>${st}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">Jam Masuk (opsional)</label>
        <input class="input" name="check_in_time" value="${esc(record?.check_in_time || '')}" placeholder="07:05:00" />
      </div>
      <div class="form-field">
        <label class="form-label">Jam Pulang (opsional)</label>
        <input class="input" name="check_out_time" value="${esc(record?.check_out_time || '')}" placeholder="14:30:00" />
      </div>
      <div class="form-field full">
        <label class="form-label">Catatan / Keterangan</label>
        <input class="input" name="notes" value="${esc(record?.notes || '')}" placeholder="Contoh: Surat izin orang tua" />
      </div>
      <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;margin-top:6px">
        <button type="button" class="btn" id="cancelManualAtt">Batal</button>
        <button type="submit" class="btn btn-primary btn-glow">Simpan Kehadiran</button>
      </div>
    </form>
  `);

  document.getElementById('cancelManualAtt')?.addEventListener('click', () => ctx.closeModal());
  document.getElementById('manualAttForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      await api.recordManualAttendance(payload);
      ctx.toast('Catatan kehadiran berhasil disimpan.', 'success');
      ctx.closeModal();
      renderRekapView(ctx);
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });
}
