import { api, esc, generateQrDataUrl, getInitials } from '../api.js';

let cardFilter = { class_name: 'ALL', search: '', theme: null };
const selectedIds = new Set();

function renderStudentCardHtml(student, school, theme, qrSrc) {
  const logoHtml = school.logo_data
    ? `<img src="${esc(school.logo_data)}" alt="Logo" style="width:100%;height:100%;object-fit:contain" />`
    : `<span>${esc(getInitials(school.name))}</span>`;

  return `
    <article class="id-card theme-${theme === 'official' ? 'official' : 'cosmic'}">
      <div class="id-card-header">
        <div class="id-card-school-logo">${logoHtml}</div>
        <div style="min-width:0;flex:1">
          <div style="font-size:0.78rem;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(school.name)}</div>
          <div style="font-size:0.68rem;opacity:0.75">Kartu Pelajar &amp; Presensi Digital · TA ${esc(school.academic_year)}</div>
        </div>
      </div>

      <div class="id-card-body">
        <div style="min-width:0">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
            <span class="avatar-circle" style="background:${esc(student.photo_color)};width:38px;height:38px">${esc(getInitials(student.name))}</span>
            <div style="min-width:0">
              <div class="id-card-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(student.name)}</div>
              <div class="id-card-meta">Kelas <strong>${esc(student.class_name)}</strong></div>
            </div>
          </div>
          <div class="id-card-meta">NIS : <strong>${esc(student.nis)}</strong></div>
          <div class="id-card-meta">NISN : <strong>${esc(student.nisn)}</strong></div>
          <div class="id-card-meta">Kelamin : ${student.gender === 'P' ? 'Perempuan' : 'Laki-laki'}</div>
        </div>
        <div class="id-card-qr">
          <img src="${qrSrc}" alt="QR ${esc(student.name)}" />
        </div>
      </div>

      <div class="id-card-footer">
        <span>Token: ${esc(student.qr_token)}</span>
        <span>${esc(school.npsn ? `NPSN ${school.npsn}` : 'Aktif')}</span>
      </div>
    </article>
  `;
}

export async function renderCardsView(ctx) {
  const [{ students, classes }, school, settings] = await Promise.all([
    api.listStudents({ class_name: cardFilter.class_name, search: cardFilter.search, status: 'aktif' }),
    api.getSchool(),
    api.getSettings()
  ]);

  if (!cardFilter.theme) {
    cardFilter.theme = settings.tema_kartu || 'cosmic';
  }

  const qrPairs = await Promise.all(
    students.map(async (s) => [s.id, await generateQrDataUrl(s.qr_token)])
  );
  const qrMap = new Map(qrPairs);

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Cetak Kartu Pelajar QR</h1>
        <p class="page-desc">Pilih siswa atau kelas untuk mencetak kartu presensi digital siap scan.</p>
      </div>
      <div class="toolbar">
        <button class="btn" id="btnToggleSelectAll">☑ Pilih Semua (${students.length})</button>
        <button class="btn btn-primary btn-glow" id="btnPrintCards">🖨 Cetak Kartu (${selectedIds.size || students.length})</button>
      </div>
    </div>

    <div class="card glass-panel" style="margin-bottom:16px">
      <div class="toolbar" style="justify-content:space-between">
        <div class="toolbar" style="flex:1">
          <input type="search" id="cardSearch" class="input" style="max-width:250px" placeholder="Cari siswa..." value="${esc(cardFilter.search)}" />
          <select id="cardClass" class="select" style="width:auto">
            <option value="ALL">Semua Kelas</option>
            ${classes.map((c) => `<option value="${esc(c)}" ${cardFilter.class_name === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select id="cardTheme" class="select" style="width:auto">
            <option value="cosmic" ${cardFilter.theme === 'cosmic' ? 'selected' : ''}>Tema Kartu: Futuristik Cosmic</option>
            <option value="official" ${cardFilter.theme === 'official' ? 'selected' : ''}>Tema Kartu: Resmi Cerah (Hemat Tinta)</option>
          </select>
        </div>
        <span class="summary-pill">Terpilih: <strong>${selectedIds.size}</strong> siswa</span>
      </div>
    </div>

    <div class="cards-grid">
      ${students.length
        ? students.map((s) => {
            const checked = selectedIds.has(s.id);
            return `
              <div style="display:flex;flex-direction:column;gap:8px">
                <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;cursor:pointer">
                  <input type="checkbox" class="card-select-cb" data-id="${s.id}" ${checked ? 'checked' : ''} />
                  <span>Pilih untuk cetak (${esc(s.name)})</span>
                </label>
                ${renderStudentCardHtml(s, school, cardFilter.theme, qrMap.get(s.id))}
              </div>
            `;
          }).join('')
        : '<div class="card glass-panel">Tidak ada siswa aktif pada filter ini.</div>'
      }
    </div>
  `;

  let timer;
  document.getElementById('cardSearch')?.addEventListener('input', (e) => {
    cardFilter.search = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => renderCardsView(ctx), 220);
  });
  document.getElementById('cardClass')?.addEventListener('change', (e) => {
    cardFilter.class_name = e.target.value;
    renderCardsView(ctx);
  });
  document.getElementById('cardTheme')?.addEventListener('change', (e) => {
    cardFilter.theme = e.target.value;
    renderCardsView(ctx);
  });

  ctx.container.querySelectorAll('.card-select-cb').forEach((cb) => {
    cb.addEventListener('change', () => {
      const id = Number(cb.dataset.id);
      if (cb.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      renderCardsView(ctx);
    });
  });

  document.getElementById('btnToggleSelectAll')?.addEventListener('click', () => {
    const allSelected = students.length > 0 && students.every((s) => selectedIds.has(s.id));
    if (allSelected) {
      students.forEach((s) => selectedIds.delete(s.id));
    } else {
      students.forEach((s) => selectedIds.add(s.id));
    }
    renderCardsView(ctx);
  });

  document.getElementById('btnPrintCards')?.addEventListener('click', () => {
    const targetStudents = selectedIds.size > 0
      ? students.filter((s) => selectedIds.has(s.id))
      : students;

    if (!targetStudents.length) {
      ctx.toast('Tidak ada kartu untuk dicetak.', 'error');
      return;
    }

    const printRoot = document.getElementById('printRoot');
    printRoot.innerHTML = `
      <div class="print-cards-grid">
        ${targetStudents.map((s) => renderStudentCardHtml(s, school, cardFilter.theme, qrMap.get(s.id))).join('')}
      </div>
    `;
    window.print();
  });
}
