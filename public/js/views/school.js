import { api, esc } from '../api.js';

export async function renderSchoolView(ctx) {
  const school = await api.getSchool();
  let logoData = school.logo_data || '';

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Data Sekolah</h1>
        <p class="page-desc">Identitas resmi sekolah yang ditampilkan pada aplikasi, laporan rekap, dan kartu pelajar digital.</p>
      </div>
    </div>

    <div class="card glass-panel">
      <form id="schoolForm" class="form-grid">
        <div class="form-field full" style="flex-direction:row;align-items:center;gap:18px;flex-wrap:wrap">
          <div id="schoolLogoPreview" style="width:84px;height:84px;border-radius:16px;border:1px dashed rgba(135,148,255,0.45);background:rgba(10,14,42,0.75);display:grid;place-items:center;overflow:hidden;flex-shrink:0">
            ${logoData
              ? `<img src="${esc(logoData)}" alt="Logo Sekolah" style="width:100%;height:100%;object-fit:contain" />`
              : '<span style="font-size:2rem">🏫</span>'
            }
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <label class="form-label">Logo Sekolah (PNG/JPG/SVG maks. 1 MB)</label>
            <div class="toolbar">
              <input type="file" id="schoolLogoFile" accept="image/*" class="input" style="width:auto;padding:7px 10px" />
              <button type="button" class="btn btn-sm" id="removeSchoolLogo">Hapus Logo</button>
            </div>
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="schName">Nama Sekolah *</label>
          <input class="input" id="schName" name="name" value="${esc(school.name)}" required />
        </div>

        <div class="form-field">
          <label class="form-label" for="schNpsn">NPSN</label>
          <input class="input" id="schNpsn" name="npsn" value="${esc(school.npsn)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schJenjang">Jenjang Pendidikan</label>
          <select class="select" id="schJenjang" name="jenjang">
            ${['SD', 'SMP', 'SMA', 'SMK', 'MI', 'MTs', 'MA'].map((j) =>
              `<option value="${j}" ${school.jenjang === j ? 'selected' : ''}>${j}</option>`
            ).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="schYear">Tahun Ajaran &amp; Semester</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <input class="input" name="academic_year" value="${esc(school.academic_year)}" placeholder="2026/2027" />
            <select class="select" name="semester">
              <option value="Ganjil" ${school.semester === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
              <option value="Genap" ${school.semester === 'Genap' ? 'selected' : ''}>Genap</option>
            </select>
          </div>
        </div>

        <div class="form-field full">
          <label class="form-label" for="schAddress">Alamat Lengkap</label>
          <input class="input" id="schAddress" name="address" value="${esc(school.address)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schPhone">Telepon</label>
          <input class="input" id="schPhone" name="phone" value="${esc(school.phone)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schEmail">Email Resmi</label>
          <input class="input" id="schEmail" name="email" type="email" value="${esc(school.email)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schWeb">Website</label>
          <input class="input" id="schWeb" name="website" value="${esc(school.website)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schPrincipal">Nama Kepala Sekolah</label>
          <input class="input" id="schPrincipal" name="principal_name" value="${esc(school.principal_name)}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="schPrincipalNip">NIP Kepala Sekolah</label>
          <input class="input" id="schPrincipalNip" name="principal_nip" value="${esc(school.principal_nip)}" />
        </div>

        <div class="form-field full" style="flex-direction:row;justify-content:flex-end;margin-top:8px">
          <button type="submit" class="btn btn-primary btn-glow">💾 Simpan Profil Sekolah</button>
        </div>
      </form>
    </div>
  `;

  const previewEl = document.getElementById('schoolLogoPreview');
  document.getElementById('schoolLogoFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      ctx.toast('Ukuran file logo maksimal 1 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      logoData = String(reader.result || '');
      previewEl.innerHTML = `<img src="${esc(logoData)}" alt="Logo Sekolah" style="width:100%;height:100%;object-fit:contain" />`;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('removeSchoolLogo')?.addEventListener('click', () => {
    logoData = '';
    previewEl.innerHTML = '<span style="font-size:2rem">🏫</span>';
  });

  document.getElementById('schoolForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.logo_data = logoData;
    try {
      const updated = await api.updateSchool(payload);
      ctx.setSchool(updated);
      ctx.toast('Data sekolah berhasil diperbarui.', 'success');
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  });
}
