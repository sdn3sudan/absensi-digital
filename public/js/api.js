import { localBackend } from './localBackend.js';

const API_BASE_KEY = 'absensi_api_base_url';

/**
 * Escape text safely before inserting into HTML template literals.
 * @param {any} value
 * @returns {string}
 */
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Get initials (up to 2 letters) from a person's full name.
 * @param {string} name
 * @returns {string}
 */
export function getInitials(name) {
  const parts = String(name || 'S').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

/**
 * Get today's local date formatted as YYYY-MM-DD.
 * @returns {string}
 */
export function todayIsoLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Play pleasant Web Audio notification chime (no external audio files needed).
 * @param {'success'|'error'} kind
 * @param {boolean} enabled
 */
export function playScanTone(kind = 'success', enabled = true) {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(210, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

/**
 * Generate a crisp SVG Data URL for any QR payload directly in the browser.
 * Falls back to /api/qr when window.QRCode is unavailable.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function generateQrDataUrl(text) {
  if (typeof window.QRCode?.toString === 'function') {
    const svg = await window.QRCode.toString(String(text), {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  return `./api/qr?text=${encodeURIComponent(text)}`;
}

/**
 * Trigger browser file download from string content.
 */
export function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==================== DUAL-MODE BACKEND ADAPTER ====================

let backendMode = 'detecting'; // 'remote' | 'local'
let resolvedBaseUrl = '';

export function getCustomApiBase() {
  const urlParam = new URLSearchParams(window.location.search).get('api');
  if (urlParam) {
    const cleaned = urlParam.replace(/\/+$/, '');
    localStorage.setItem(API_BASE_KEY, cleaned);
    return cleaned;
  }
  return (localStorage.getItem(API_BASE_KEY) || '').replace(/\/+$/, '');
}

export function setCustomApiBase(url) {
  const cleaned = String(url || '').trim().replace(/\/+$/, '');
  if (cleaned) localStorage.setItem(API_BASE_KEY, cleaned);
  else localStorage.removeItem(API_BASE_KEY);
  backendMode = 'detecting';
}

export function getBackendMode() {
  return { mode: backendMode, apiBase: resolvedBaseUrl };
}

export async function detectBackendMode() {
  if (backendMode !== 'detecting') return backendMode;

  const customBase = getCustomApiBase();
  if (window.location.protocol === 'file:' && !customBase) {
    backendMode = 'local';
    resolvedBaseUrl = '';
    return backendMode;
  }

  const candidateBase = customBase || '.';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1400);
    const res = await fetch(`${candidateBase}/api/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json?.ok && json?.data?.status === 'healthy') {
        backendMode = 'remote';
        resolvedBaseUrl = customBase;
        return backendMode;
      }
    }
  } catch {
    // Static HTML / GitHub Pages fallback
  }

  backendMode = 'local';
  resolvedBaseUrl = '';
  return backendMode;
}

async function remoteRequest(relPath, options = {}) {
  const prefix = resolvedBaseUrl || '.';
  const res = await fetch(`${prefix}${relPath}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  return json.data;
}

async function callBackend(remoteFn, localFn) {
  const mode = await detectBackendMode();
  if (mode === 'remote') return remoteFn();
  return localFn();
}

export const api = {
  getDashboard: (days = 7) =>
    callBackend(() => remoteRequest(`/api/dashboard?days=${days}`), () => localBackend.getDashboard(days)),
  getSchool: () =>
    callBackend(() => remoteRequest('/api/school'), () => localBackend.getSchool()),
  updateSchool: (payload) =>
    callBackend(() => remoteRequest('/api/school', { method: 'PUT', body: JSON.stringify(payload) }), () => localBackend.updateSchool(payload)),
  listStudents: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.class_name) qs.set('class_name', params.class_name);
    if (params.status) qs.set('status', params.status);
    return callBackend(() => remoteRequest(`/api/students?${qs.toString()}`), () => localBackend.listStudents(params));
  },
  createStudent: (payload) =>
    callBackend(() => remoteRequest('/api/students', { method: 'POST', body: JSON.stringify(payload) }), () => localBackend.createStudent(payload)),
  updateStudent: (id, payload) =>
    callBackend(() => remoteRequest(`/api/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }), () => localBackend.updateStudent(id, payload)),
  deleteStudent: (id) =>
    callBackend(() => remoteRequest(`/api/students/${id}`, { method: 'DELETE' }), () => localBackend.deleteStudent(id)),
  importStudents: (rows) =>
    callBackend(() => remoteRequest('/api/students/import', { method: 'POST', body: JSON.stringify({ rows }) }), () => localBackend.importStudents(rows)),
  scanAttendance: (payload) =>
    callBackend(() => remoteRequest('/api/attendance/scan', { method: 'POST', body: JSON.stringify(payload) }), () => localBackend.scanAttendance(payload)),
  recordManualAttendance: (payload) =>
    callBackend(() => remoteRequest('/api/attendance/manual', { method: 'POST', body: JSON.stringify(payload) }), () => localBackend.recordManualAttendance(payload)),
  deleteAttendance: (id) =>
    callBackend(() => remoteRequest(`/api/attendance/${id}`, { method: 'DELETE' }), () => localBackend.deleteAttendance(id)),
  getRekap: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.date_from) qs.set('date_from', params.date_from);
    if (params.date_to) qs.set('date_to', params.date_to);
    if (params.class_name) qs.set('class_name', params.class_name);
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    return callBackend(() => remoteRequest(`/api/attendance/rekap?${qs.toString()}`), () => localBackend.getRekap(params));
  },
  exportRekapCsv: async (params = {}) => {
    const { records } = await api.getRekap(params);
    const header = ['Tanggal', 'NIS', 'NISN', 'Nama Siswa', 'Kelas', 'Status', 'Jam Masuk', 'Jam Pulang', 'Metode', 'Catatan'];
    const escapeCell = (val) => `"${String(val ?? '').replaceAll('"', '""')}"`;
    const lines = [
      header.map(escapeCell).join(','),
      ...records.map((r) => [
        r.date, r.nis, r.nisn, r.name, r.class_name, r.status,
        r.check_in_time || '-', r.check_out_time || '-', r.scan_method, r.notes || ''
      ].map(escapeCell).join(','))
    ];
    triggerFileDownload('rekap-absensi.csv', `\uFEFF${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
  },
  getSettings: () =>
    callBackend(() => remoteRequest('/api/settings'), () => localBackend.getSettings()),
  updateSettings: (payload) =>
    callBackend(() => remoteRequest('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }), () => localBackend.updateSettings(payload)),
  downloadBackup: async () => {
    const mode = await detectBackendMode();
    if (mode === 'remote') {
      const prefix = resolvedBaseUrl || '.';
      window.location.href = `${prefix}/api/backup`;
      return;
    }
    const backup = await localBackend.exportBackup();
    triggerFileDownload('backup-absensi-digital.json', JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
  },
  restoreBackup: (backupObj) =>
    callBackend(() => remoteRequest('/api/backup/restore', { method: 'POST', body: JSON.stringify(backupObj) }), () => localBackend.restoreBackup(backupObj)),
  getResetOverview: () =>
    callBackend(() => remoteRequest('/api/reset'), () => localBackend.getResetOverview()),
  executeReset: (payload) =>
    callBackend(() => remoteRequest('/api/reset', { method: 'POST', body: JSON.stringify(payload) }), () => localBackend.executeReset(payload))
};
