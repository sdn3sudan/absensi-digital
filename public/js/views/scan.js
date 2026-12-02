import { api, esc, getInitials, playScanTone, todayIsoLocal } from '../api.js';

let scanMode = 'auto';

export async function renderScanView(ctx) {
  const [{ students }, settings, rekap] = await Promise.all([
    api.listStudents({ status: 'aktif' }),
    api.getSettings(),
    api.getRekap({ date_from: todayIsoLocal(), date_to: todayIsoLocal() })
  ]);

  let mediaStream = null;
  let rafId = null;
  let lastDecoded = '';
  let lastDecodedAt = 0;
  let scanningActive = false;

  const stopCamera = () => {
    scanningActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
  };
  ctx.registerCleanup(stopCamera);

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Scan Absen Digital</h1>
        <p class="page-desc">Scan kartu QR via kamera, alat scanner USB, input NISN manual, atau tap simulasi cepat.</p>
      </div>
      <div class="toolbar">
        <select id="scanModeSelect" class="select" style="width:auto">
          <option value="auto" ${scanMode === 'auto' ? 'selected' : ''}>Mode: Otomatis (Masuk / Pulang)</option>
          <option value="in" ${scanMode === 'in' ? 'selected' : ''}>Mode: Khusus Absen Masuk</option>
          <option value="out" ${scanMode === 'out' ? 'selected' : ''}>Mode: Khusus Absen Pulang</option>
        </select>
        <span class="summary-pill">Batas Masuk: <strong>${esc(settings.jam_masuk)}</strong> (+${settings.toleransi_menit}m)</span>
      </div>
    </div>

    <div class="scan-grid">
      <div style="display:flex;flex-direction:column;gap:16px">
        <!-- Camera Scanner Card -->
        <div class="card glass-panel">
          <div class="card-header">
            <div>
              <h2 class="card-title">📷 Pemindai Kamera QR</h2>
              <p class="card-subtitle" id="camStatusText">Klik "Aktifkan Kamera" untuk memindai kartu pelajar QR</p>
            </div>
            <div class="toolbar">
              <button class="btn btn-primary btn-glow btn-sm" id="btnStartCam">▶ Aktifkan Kamera</button>
              <button class="btn btn-sm hidden" id="btnStopCam">■ Matikan</button>
            </div>
          </div>
          <div class="camera-stage">
            <video id="scanVideo" playsinline muted class="hidden"></video>
            <canvas id="scanCanvas" class="hidden"></canvas>
            <div class="scan-reticle hidden" id="scanReticle">
              <div class="scan-laser"></div>
            </div>
            <div id="camPlaceholder" style="text-align:center;color:var(--text-secondary);padding:20px">
              <div style="font-size:2.4rem;margin-bottom:8px">🪪</div>
              <div>Kamera belum aktif. Gunakan tombol di atas atau scanner USB / simulasi di bawah.</div>
            </div>
          </div>
        </div>

        <!-- USB / Manual Scanner Input -->
        <div class="card glass-panel">
          <div class="card-header">
            <div>
              <h2 class="card-title">⌨ Scanner Barcode USB / Input Manual</h2>
              <p class="card-subtitle">Arahkan kursor ke kolom di bawah untuk scanner USB, atau ketik NIS / NISN / Token QR lalu tekan Enter</p>
            </div>
          </div>
          <form id="manualScanForm" class="toolbar">
            <input
              type="text"
              id="scanCodeInput"
              class="input"
              style="flex:1"
              placeholder="Contoh: 0091234502 atau ABS-0091234502-DEMO02"
              autocomplete="off"
            />
            <button type="submit" class="btn btn-cyan">Proses Absen</button>
          </form>

          <div style="margin-top:14px">
            <div class="form-label" style="margin-bottom:8px">⚡ Simulasi Tap Kartu Cepat (klik siswa untuk uji scan):</div>
            <div class="sim-chips">
              ${students.map((s) => `
                <button type="button" class="sim-chip" data-sim-code="${esc(s.qr_token)}">
                  ${esc(s.name)} (${esc(s.class_name)})
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <!-- Result Feedback & Today's Live Log -->
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card glass-panel" id="scanResultBox">
          <div class="card-header">
            <div>
              <h2 class="card-title">Status Pemindaian</h2>
              <p class="card-subtitle">Menunggu kartu siswa...</p>
            </div>
          </div>
          <div style="padding:18px;border-radius:14px;background:rgba(10,14,42,0.65);border:1px dashed rgba(135,148,255,0.28);text-align:center;color:var(--text-muted)">
            Hasil verifikasi QR, jam masuk/pulang, dan status kehadiran akan tampil di sini.
          </div>
        </div>

        <div class="card glass-panel" style="flex:1">
          <div class="card-header">
            <div>
              <h2 class="card-title">Log Presensi Hari Ini</h2>
              <p class="card-subtitle" id="todayScanCount">${rekap.records.length} tercatat hari ini</p>
            </div>
          </div>
          <div class="feed-list" id="todayScanFeed" style="max-height:360px;overflow-y:auto">
            ${renderTodayFeed(rekap.records)}
          </div>
        </div>
      </div>
    </div>
  `;

  const codeInput = document.getElementById('scanCodeInput');
  if (settings.auto_focus_kiosk) {
    codeInput?.focus();
  }

  document.getElementById('scanModeSelect')?.addEventListener('change', (e) => {
    scanMode = e.target.value;
  });

  async function submitScan(code, method = 'qr') {
    const resultBox = document.getElementById('scanResultBox');
    try {
      const res = await api.scanAttendance({ code, mode: scanMode, method });
      playScanTone('success', Boolean(settings.suara_scan));
      ctx.toast(res.message, 'success');

      const s = res.student;
      const log = res.log;
      resultBox.innerHTML = `
        <div class="card-header">
          <div>
            <h2 class="card-title" style="color:#6ee7b7">✓ Scan Berhasil (${res.action === 'check_out' ? 'Pulang' : 'Masuk'})</h2>
            <p class="card-subtitle">${esc(res.message)}</p>
          </div>
          <span class="badge badge-${esc(log.status.toLowerCase())}">${esc(log.status)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;padding:14px;border-radius:14px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35)">
          <span class="avatar-circle" style="width:48px;height:48px;font-size:1rem;background:${esc(s.photo_color)}">${esc(getInitials(s.name))}</span>
          <div>
            <div style="font-weight:800;font-size:1.05rem">${esc(s.name)}</div>
            <div style="font-size:0.84rem;color:var(--text-secondary)">Kelas ${esc(s.class_name)} · NISN ${esc(s.nisn)}</div>
            <div style="font-size:0.82rem;color:var(--cyan);margin-top:3px">
              Masuk: ${esc(log.check_in_time || '-')} · Pulang: ${esc(log.check_out_time || '-')}
            </div>
          </div>
        </div>
      `;

      const latest = await api.getRekap({ date_from: todayIsoLocal(), date_to: todayIsoLocal() });
      document.getElementById('todayScanFeed').innerHTML = renderTodayFeed(latest.records);
      document.getElementById('todayScanCount').textContent = `${latest.records.length} tercatat hari ini`;
    } catch (err) {
      playScanTone('error', Boolean(settings.suara_scan));
      ctx.toast(err.message, 'error');
      resultBox.innerHTML = `
        <div class="card-header">
          <div>
            <h2 class="card-title" style="color:#fda4af">✕ Scan Ditolak</h2>
            <p class="card-subtitle">${esc(err.message)}</p>
          </div>
        </div>
      `;
    }
  }

  document.getElementById('manualScanForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = codeInput.value.trim();
    if (!val) return;
    codeInput.value = '';
    await submitScan(val, 'scanner_usb');
    if (settings.auto_focus_kiosk) codeInput.focus();
  });

  ctx.container.querySelectorAll('[data-sim-code]').forEach((btn) => {
    btn.addEventListener('click', () => submitScan(btn.dataset.simCode, 'simulasi'));
  });

  const videoEl = document.getElementById('scanVideo');
  const canvasEl = document.getElementById('scanCanvas');
  const reticleEl = document.getElementById('scanReticle');
  const placeholderEl = document.getElementById('camPlaceholder');
  const camStatusText = document.getElementById('camStatusText');
  const btnStart = document.getElementById('btnStartCam');
  const btnStop = document.getElementById('btnStopCam');

  btnStop?.addEventListener('click', () => {
    stopCamera();
    videoEl.classList.add('hidden');
    reticleEl.classList.add('hidden');
    placeholderEl.classList.remove('hidden');
    btnStop.classList.add('hidden');
    btnStart.classList.remove('hidden');
    camStatusText.textContent = 'Kamera dimatikan.';
  });

  btnStart?.addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      ctx.toast('Browser tidak mendukung akses kamera atau memerlukan HTTPS/localhost.', 'error');
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      videoEl.srcObject = mediaStream;
      await videoEl.play();
      scanningActive = true;

      placeholderEl.classList.add('hidden');
      videoEl.classList.remove('hidden');
      reticleEl.classList.remove('hidden');
      btnStart.classList.add('hidden');
      btnStop.classList.remove('hidden');
      camStatusText.textContent = 'Kamera aktif — arahkan QR kartu pelajar ke kotak pemindai.';

      const detector = 'BarcodeDetector' in window
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null;
      const canvasCtx = canvasEl.getContext('2d', { willReadFrequently: true });

      const scanFrame = async () => {
        if (!scanningActive) return;
        if (videoEl.readyState >= 2) {
          let decoded = '';
          if (detector) {
            try {
              const codes = await detector.detect(videoEl);
              if (codes.length && codes[0].rawValue) decoded = codes[0].rawValue;
            } catch {
              // fallback to jsQR below
            }
          }
          if (!decoded && typeof window.jsQR === 'function') {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
            canvasCtx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
            const imgData = canvasCtx.getImageData(0, 0, canvasEl.width, canvasEl.height);
            const code = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) decoded = code.data;
          }

          const nowMs = Date.now();
          if (decoded && (decoded !== lastDecoded || nowMs - lastDecodedAt > 3500)) {
            lastDecoded = decoded;
            lastDecodedAt = nowMs;
            await submitScan(decoded, 'kamera_qr');
          }
        }
        rafId = requestAnimationFrame(scanFrame);
      };
      rafId = requestAnimationFrame(scanFrame);
    } catch (err) {
      ctx.toast(`Gagal mengakses kamera: ${err.message}`, 'error');
    }
  });
}

function renderTodayFeed(records) {
  if (!records.length) {
    return '<div class="card-subtitle">Belum ada absensi tercatat hari ini.</div>';
  }
  return records.map((r) => `
    <div class="feed-item">
      <div style="display:flex;align-items:center;gap:10px;min-width:0">
        <span class="avatar-circle" style="background:${esc(r.photo_color)}">${esc(getInitials(r.name))}</span>
        <div style="min-width:0">
          <div style="font-weight:700;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.name)}</div>
          <div style="font-size:0.75rem;color:var(--text-muted)">${esc(r.class_name)} · Masuk ${esc(r.check_in_time || '-')} ${r.check_out_time ? `· Pulang ${esc(r.check_out_time)}` : ''}</div>
        </div>
      </div>
      <span class="badge badge-${esc(r.status.toLowerCase())}">${esc(r.status)}</span>
    </div>
  `).join('');
}
