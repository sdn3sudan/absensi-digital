import { api, detectBackendMode, esc, getBackendMode, getInitials } from './api.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderSchoolView } from './views/school.js';
import { renderStudentsView } from './views/students.js';
import { renderRekapView } from './views/rekap.js';
import { renderCardsView } from './views/cards.js';
import { renderScanView } from './views/scan.js';
import { renderResetView } from './views/reset.js';
import { renderSettingsView } from './views/settings.js';

const ROUTES = {
  'dashboard': { title: 'Dashboard', render: renderDashboardView },
  'data-sekolah': { title: 'Data Sekolah', render: renderSchoolView },
  'data-siswa': { title: 'Data Siswa', render: renderStudentsView },
  'rekap': { title: 'Rekap Absensi', render: renderRekapView },
  'cetak-kartu': { title: 'Cetak Kartu', render: renderCardsView },
  'scan-absen': { title: 'Scan Absen', render: renderScanView },
  'reset': { title: 'Reset Data', render: renderResetView },
  'pengaturan': { title: 'Pengaturan', render: renderSettingsView }
};

let currentRoute = 'dashboard';
let activeSchool = null;
let activeCleanup = null;

const pageContent = document.getElementById('pageContent');
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const modalOverlay = document.getElementById('modalOverlay');
const modalTitle = document.getElementById('modalTitle');
const modalBody = document.getElementById('modalBody');
const toastContainer = document.getElementById('toastContainer');

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalOverlay.classList.remove('hidden');
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalBody.innerHTML = '';
}

function setSchool(school) {
  activeSchool = school;
  document.getElementById('sidebarSchoolName').textContent = school.name;
  document.getElementById('sidebarSchoolMeta').textContent = `${school.jenjang} · TA ${school.academic_year} (${school.semester})`;
}

function setOperatorName(name) {
  const display = name || 'Operator';
  document.getElementById('operatorNameDisplay').textContent = display;
  document.getElementById('operatorAvatar').textContent = getInitials(display);
}

function refreshBackendBadge() {
  const { mode, apiBase } = getBackendMode();
  const el = document.getElementById('sidebarBackendMode');
  if (!el) return;
  if (mode === 'remote') {
    el.style.color = '#6ee7b7';
    el.textContent = apiBase ? '● API Server Eksternal' : '● Backend: Node.js + SQLite';
  } else {
    el.style.color = '#67e8f9';
    el.textContent = '● Mode Statis (LocalStorage)';
  }
}

const appContext = {
  container: pageContent,
  navigate,
  toast,
  openModal,
  closeModal,
  setSchool,
  getSchool: () => activeSchool,
  setOperatorName,
  refreshBackendBadge,
  registerCleanup: (fn) => { activeCleanup = fn; }
};

async function navigate(route, pushHash = true) {
  const target = ROUTES[route] ? route : 'dashboard';
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  currentRoute = target;
  if (pushHash) {
    window.location.hash = target;
  }

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === target);
  });
  document.getElementById('currentPageTitle').textContent = ROUTES[target].title;

  sidebar.classList.remove('open');
  sidebarBackdrop.classList.remove('open');

  pageContent.innerHTML = '<div class="card glass-panel">Memuat halaman...</div>';
  try {
    await ROUTES[target].render(appContext);
  } catch (err) {
    pageContent.innerHTML = `<div class="card glass-panel">Gagal memuat halaman: ${esc(err.message)}</div>`;
    toast(err.message, 'error');
  }
}

// ==================== TOPBAR & GLOBAL SEARCH ====================
function initTopbarAndNav() {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  document.getElementById('quickScanBtn')?.addEventListener('click', () => navigate('scan-absen'));
  document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    sidebarBackdrop.classList.toggle('open');
  });
  sidebarBackdrop?.addEventListener('click', () => {
    sidebar.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
  });

  document.getElementById('modalCloseBtn')?.addEventListener('click', closeModal);
  modalOverlay?.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // Live clock
  const clockEl = document.getElementById('clockText');
  const tickClock = () => {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('id-ID', { hour12: false });
  };
  tickClock();
  setInterval(tickClock, 1000);

  // Global quick search
  const searchInput = document.getElementById('globalSearchInput');
  const dropdown = document.getElementById('globalSearchDropdown');
  let searchTimer;

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim();
    clearTimeout(searchTimer);
    if (!q) {
      dropdown.classList.add('hidden');
      dropdown.innerHTML = '';
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        const { students } = await api.listStudents({ search: q });
        if (!students.length) {
          dropdown.innerHTML = '<div class="search-hit" style="color:var(--text-muted)">Siswa tidak ditemukan</div>';
        } else {
          dropdown.innerHTML = students.slice(0, 6).map((s) => `
            <div class="search-hit" data-jump-nisn="${esc(s.nisn)}">
              <div>
                <strong>${esc(s.name)}</strong>
                <div style="font-size:0.74rem;color:var(--text-muted)">${esc(s.class_name)} · NISN ${esc(s.nisn)}</div>
              </div>
              <span class="badge badge-${esc(s.status)}">${esc(s.status)}</span>
            </div>
          `).join('');
          dropdown.querySelectorAll('[data-jump-nisn]').forEach((row) => {
            row.addEventListener('click', () => {
              dropdown.classList.add('hidden');
              searchInput.value = '';
              navigate('data-siswa');
            });
          });
        }
        dropdown.classList.remove('hidden');
      } catch {
        dropdown.classList.add('hidden');
      }
    }, 200);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.global-search-wrap')) {
      dropdown?.classList.add('hidden');
    }
  });
}

// ==================== COSMIC WAVE BACKGROUND ====================
function initCosmicWaves() {
  const canvas = document.getElementById('cosmicBg');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let t = 0;

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  const draw = () => {
    const { width, height } = canvas;
    ctx.clearRect(0, 0, width, height);

    const waves = [
      { amp: 48, freq: 0.0022, speed: 0.008, yFrac: 0.78, color: 'rgba(99, 102, 241, 0.22)' },
      { amp: 60, freq: 0.0018, speed: 0.006, yFrac: 0.84, color: 'rgba(34, 211, 238, 0.16)' },
      { amp: 42, freq: 0.0028, speed: 0.011, yFrac: 0.89, color: 'rgba(236, 72, 153, 0.14)' }
    ];

    for (const w of waves) {
      ctx.beginPath();
      const baseY = height * w.yFrac;
      for (let x = 0; x <= width; x += 24) {
        const y = baseY + Math.sin(x * w.freq + t * w.speed * 60) * w.amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    t += 0.016;
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

// ==================== BOOTSTRAP ====================
async function bootstrap() {
  initCosmicWaves();
  initTopbarAndNav();

  try {
    await detectBackendMode();
    refreshBackendBadge();
    const [school, settings] = await Promise.all([api.getSchool(), api.getSettings()]);
    setSchool(school);
    setOperatorName(settings.operator_name);
  } catch (err) {
    toast(`Gagal memuat konfigurasi awal: ${err.message}`, 'error');
  }

  const hashRoute = window.location.hash.replace('#', '');
  await navigate(ROUTES[hashRoute] ? hashRoute : 'dashboard', false);

  window.addEventListener('hashchange', () => {
    const r = window.location.hash.replace('#', '');
    if (ROUTES[r] && r !== currentRoute) {
      navigate(r, false);
    }
  });
}

bootstrap();
