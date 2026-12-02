import { api, esc, generateQrDataUrl, getInitials } from '../api.js';

let filterState = { search: '', class_name: 'ALL', status: 'ALL' };

export async function renderStudentsView(ctx) {
  const { students, classes } = await api.listStudents(filterState);

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Data Siswa</h1>
        <p class="page-desc">Kelola data peserta didik, kode QR identitas, dan import massal CSV.</p>
      </div>
      <div class="toolbar">
        <button class="btn" id="btnImportCsv">📥 Import CSV</button>
        <button class="btn btn-primary btn-glow" id="btnAddStudent">＋ Tambah Siswa</button>
      </div>
    </div>

    <div class="card glass-panel" style="margin-bottom:16px">
      <div class="toolbar" style="justify-content:space-between">
        <div class="toolbar" style="flex:1">
          <input type="search" id="stuSearch" class="input" style="max-width:280px" placeholder="Cari nama, NIS, NISN..." value="${esc(filterState.search)}" />
          <select id="stuClass" class="select" style="width:auto">
            <option value="ALL">Semua Kelas</option>
            ${classes.map((c) => `<option value="${esc(c)}" ${filterState.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select id="stuStatus" class="select" style="width:auto">
            <option value="ALL" ${filterState.status === 'ALL' ? 'selected' : ''}>Semua Status</option>
            <option value="aktif" ${filterState.status === 'aktif' ? 'selected' : ''}>Aktif</option>
            <option value="nonaktif" ${filterState.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option>
          </select>
        </div>
        <span class="summary-pill">Total Ditampilkan: <strong>${students.length}</strong></span>
      </div>
    </div>

    <div class="card glass-panel">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Siswa</th>
              <th>NIS / NISN</th>
              <th>Kelas</th>
              <th>L/P</th>
              <th>No. HP Ortu</th>
              <th>Token QR</th>
              <th>Status</th>
              <th style="text-align:right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${students.length
              ? students.map((s) => `
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px">
                        <span class="avatar-circle" style="background:${esc(s.photo_color)}">${esc(getInitials(s.name))}</span>
                        <div>
                          <div style="font-weight:700">${esc(s.name)}</div>
                          <div style="font-size:0.75rem;color:var(--text-muted)">${esc(s.address || '-')}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>${esc(s.nis)}</div>
                      <div style="font-size:0.75rem;color:var(--cyan)">${esc(s.nisn)}</div>
                    </td>
                    <td><strong>${esc(s.class_name)}</strong></td>
                    <td>${esc(s.gender)}</td>
                    <td>${esc(s.parent_phone || '-')}</td>
                    <td><code style="font-size:0.76rem;color:#c4b5fd">${esc(s.qr_token)}</code></td>
                    <td><span class="badge badge-${esc(s.status)}">${esc(s.status)}</span></td>
                    <td style="text-align:right;white-space:nowrap">
                      <button class="btn btn-sm" data-qr="${s.id}">QR</button>
                      <button class="btn btn-sm" data-edit="${s.id}">Edit</button>
                      <button class="btn btn-sm btn-danger" data-del="${s.id}">Hapus</button>
                    </td>
                  </tr>
                `).join('')
              : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:26px">Tidak ada data siswa yang cocok.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  let searchTimer;
  document.getElementById('stuSearch')?.addEventListener('input', (e) => {
    filterState.search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderStudentsView(ctx), 220);
  });
  document.getElementById('stuClass')?.addEventListener('change', (e) => {
    filterState.class_name = e.target.value;
    renderStudentsView(ctx);
  });
  document.getElementById('stuStatus')?.addEventListener('change', (e) => {
    filterState.status = e.target.value;
    renderStudentsView(ctx);
  });

  document.getElementById('btnAddStudent')?.addEventListener('click', () => openStudentModal(ctx, null));
  document.getElementById('btnImportCsv')?.addEventListener('click', () => openImportModal(ctx));

  ctx.container.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const student = students.find((s) => s.id === Number(btn.dataset.edit));
      if (student) openStudentModal(ctx, student);
    });
  });

  ctx.container.querySelectorAll('[data-qr]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const student = students.find((s) => s.id === Number(btn.dataset.qr));
      if (!student) return;
      const qrDataUrl = await generateQrDataUrl(student.qr_token);
      ctx.openModal(`QR Code — ${student.name}`, `
        <div style="display:flex;flex-direction:column;align-items:center;gap:14px;text-align:center">
          <div style="background:#fff;padding:12px;border-radius:14px">
            <img src="${qrDataUrl}" alt="QR ${esc(student.name)}" width="210" height="210" />
          </div>
          <div>
            <div style="font-weight:700;font-size:1.05rem">${esc(student.name)}</div>
            <div style="color:var(--text-secondary);font-size:0.86rem">Kelas ${esc(student.class_name)} · NISN ${esc(student.nisn)}</div>
            <code style="display:inline-block;margin-top:6px;color:var(--cyan)">${esc(student.qr_token)}</code>
          </div>
        </div>
      `);
    });
  });

  ctx.container.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const student = students.find((s) => s.id === Number(btn.dataset.del));
      if (!student) return;
      if (!confirm(`Hapus siswa "${student.name}" (${student.nisn}) beserta riwayat absensinya?`)) return;
      try {
        await api.deleteStudent(student.id);
        ctx.toast(`Siswa ${student.name} berhasil dihapus.`, 'success');
        renderStudentsView(ctx);
      } catch (err) {
        ctx.toast(err.message, 'error');
      }
    });
  });
}

function openStudentModal(ctx, student) {
  const isEdit = Boolean(student);
  ctx.openModal(isEdit ? 'Edit Data Siswa' : 'Tambah Siswa Baru', `
    <form id="studentModalForm" class="form-grid">
      <div class="form-field">
        <label class="form-label">NIS *</label>
        <input class="input" name="nis" value="${esc(student?.nis || '')}" required />
      </div>
      <div class="form-field">
        <label class="form-label">NISN *</label>
        <input class="input" name="nisn" value="${esc(student?.nisn || '')}" required />
      </div>
      <div class="form-field full">
        <label class="form-label">Nama Lengkap *</label>
        <input class="input" name="name" value="${esc(student?.name || '')}" required />
      </div>
      <div class="form-field">
        <label class="form-label">Kelas *</label>
        <input class="input" name="class_name" value="${esc(student?.class_name || '')}" placeholder="Contoh: X-A" required />
      </div>
      <div class="form-field">
        <label class="form-label">Jenis Kelamin</label>
        <select class="select" name="gender">
          <option value="L" ${student?.gender !== 'P' ? 'selected' : ''}>Laki-laki (L)</option>
          <option value="P" ${student?.gender === 'P' ? 'selected' : ''}>Perempuan (P)</option>
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">No. HP Orang Tua</label>
        <input class="input" name="parent_phone" value="${esc(student?.parent_phone || '')}" />
      </div>
      <div class="form-field">
        <label class="form-label">Status</label>
        <select class="select" name="status">
          <option value="aktif" ${student?.status !== 'nonaktif' ? 'selected' : ''}>Aktif</option>
          <option value="nonaktif" ${student?.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option>
        </select>
      </div>
      <div class="form-field full">
        <label class="form-label">Alamat</label>
        <input class="input" name="address" value="${esc(student?.address || '')}" />
      </div>
      ${isEdit ? `
        <div class="form-field full">
          <label style="display:flex;align-items:center;gap:8px;font-size:0.85rem;color:var(--text-secondary)">
            <input type="checkbox" name="regenerate_qr" value="1" />
            Buat ulang Token QR baru (kartu lama tidak berlaku lagi)
          </label>
        </div>
      ` : ''}
      <div class="form-field full" style="flex-direction:row;justify-content:flex-end;gap:10px;margin-top:6px">
        <button type="button" class="btn" id="cancelStudentModal">Batal</button>
        <button type="submit" class="btn btn-primary btn-glow">${isEdit ? 'Simpan Perubahan' : 'Simpan Siswa'}</button>
      </div>
    </form>
  `);

  document.getElementById('cancelStudentModal')?.addEventListener('click', () => ctx.closeModal());
  document.getElementById('studentModalForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.regenerate_qr = fd.get('regenerate_qr') === '1';

    try {
      if (isEdit) {
        await api.updateStudent(student.id, payload);
        ctx.toast('Data siswa diperbarui.', 'success');
      } else {
        await api.createStudent(payload);
        ctx.toast('Siswa baru ditambahkan.', 'success');
      }
      ctx.closeModal();
      renderStudentsView(ctx);
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });
}

function openImportModal(ctx) {
  ctx.openModal('Import Massal Data Siswa (CSV)', `
    <div style="display:flex;flex-direction:column;gap:12px">
      <p class="card-subtitle">
        Tempel baris CSV atau pilih file <code>.csv</code> dengan format kolom:
        <code>nis,nisn,nama,kelas,jk,hp_ortu,alamat</code>
      </p>
      <input type="file" id="csvFileInput" accept=".csv,text/csv" class="input" />
      <textarea id="csvPasteArea" class="textarea" rows="7" placeholder="26020,0099990020,Rizky Pratama,X-A,L,08123456789,Jl. Merpati 1&#10;26021,0099990021,Salsa Nabila,X-B,P,08123456790,Jl. Kenari 4"></textarea>
      <div style="display:flex;justify-content:flex-end;gap:10px">
        <button type="button" class="btn" id="cancelImport">Batal</button>
        <button type="button" class="btn btn-primary btn-glow" id="submitImport">Proses Import</button>
      </div>
    </div>
  `);

  const area = document.getElementById('csvPasteArea');
  document.getElementById('csvFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => { area.value = txt; });
  });
  document.getElementById('cancelImport')?.addEventListener('click', () => ctx.closeModal());
  document.getElementById('submitImport')?.addEventListener('click', async () => {
    const raw = area.value.trim();
    if (!raw) {
      ctx.toast('Isi data CSV terlebih dahulu.', 'error');
      return;
    }
    const lines = raw.split(/\r?\n/).filter((l) => l.trim());
    const rows = [];
    lines.forEach((line, idx) => {
      const cols = line.split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      if (idx === 0 && cols[0]?.toLowerCase() === 'nis') return; // skip header
      rows.push({
        nis: cols[0] || '',
        nisn: cols[1] || '',
        name: cols[2] || '',
        class_name: cols[3] || '',
        gender: cols[4] || 'L',
        parent_phone: cols[5] || '',
        address: cols[6] || ''
      });
    });

    try {
      const res = await api.importStudents(rows);
      ctx.toast(`Import selesai: ${res.inserted} masuk, ${res.skipped} dilewati.`, res.inserted ? 'success' : 'error');
      ctx.closeModal();
      renderStudentsView(ctx);
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });
}
