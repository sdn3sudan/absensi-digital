import { api, esc, getInitials } from '../api.js';
import {
  renderClassBarChart,
  renderRingGauge,
  renderSparkline,
  renderSplineTrendChart
} from '../components/charts.js';

let selectedDays = 7;

export async function renderDashboardView(ctx) {
  const data = await api.getDashboard(selectedDays);
  const { kpis, trend, classBreakdown, anomalies, insights, recentScans } = data;

  const hadirSeries = trend.map((t) => t.hadir);
  const lateSeries = trend.map((t) => t.terlambat);
  const totalSeries = trend.map((t) => t.hadir + t.terlambat);

  ctx.container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Dashboard Presensi</h1>
        <p class="page-desc">Pantauan kehadiran real-time tanggal <strong>${esc(data.date)}</strong></p>
      </div>
      <div class="toolbar">
        <select id="dashTrendRange" class="select" style="width:auto">
          <option value="7" ${selectedDays === 7 ? 'selected' : ''}>7 Hari Terakhir</option>
          <option value="14" ${selectedDays === 14 ? 'selected' : ''}>14 Hari Terakhir</option>
          <option value="30" ${selectedDays === 30 ? 'selected' : ''}>30 Hari Terakhir</option>
        </select>
        <button class="btn btn-primary btn-glow" id="dashGoScan">📷 Buka Scan Absen</button>
      </div>
    </div>

    <!-- Top KPI + Rings Row -->
    <section class="dashboard-top-row">
      <div class="kpi-card glass-panel">
        <span class="kpi-label">Total Siswa Aktif</span>
        <div class="kpi-value">${kpis.totalStudents}</div>
        <div class="kpi-footer">
          <span class="kpi-delta">${kpis.belumAbsen} belum scan</span>
          ${renderSparkline(totalSeries, '#22d3ee', 'total')}
        </div>
      </div>

      <div class="kpi-card glass-panel">
        <span class="kpi-label">Hadir Hari Ini</span>
        <div class="kpi-value">${kpis.presentToday}</div>
        <div class="kpi-footer">
          <span class="kpi-delta" style="color:#6ee7b7">${kpis.hadirCount} tepat waktu</span>
          ${renderSparkline(hadirSeries, '#6366f1', 'hadir')}
        </div>
      </div>

      <div class="kpi-card glass-panel">
        <span class="kpi-label">Terlambat &amp; Alpha</span>
        <div class="kpi-value">${kpis.terlambatCount + kpis.alphaCount}</div>
        <div class="kpi-footer">
          <span class="kpi-delta" style="color:#fda4af">${kpis.terlambatCount} telat · ${kpis.alphaCount} alpha</span>
          ${renderSparkline(lateSeries, '#ec4899', 'late')}
        </div>
      </div>

      <div class="rings-card glass-panel">
        ${renderRingGauge(kpis.attendanceRate, 'Kehadiran', 'att', '#22d3ee', '#3b82f6')}
        ${renderRingGauge(kpis.onTimeRate, 'Tepat Waktu', 'ontime', '#8b5cf6', '#6366f1')}
        ${renderRingGauge(kpis.permitRate, 'Izin / Sakit', 'permit', '#ec4899', '#8b5cf6')}
      </div>
    </section>

    <!-- Middle Chart + Anomaly Row -->
    <section class="dashboard-mid-row">
      <div class="card glass-panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Tren Kehadiran (${selectedDays} Hari)</h2>
            <p class="card-subtitle">Kurva biru muda: Hadir · Merah muda: Terlambat · Ungu putus: Izin/Sakit</p>
          </div>
          <span class="badge badge-aktif">Live Analytics</span>
        </div>
        <div class="trend-chart-wrap">
          ${renderSplineTrendChart(trend)}
        </div>
      </div>

      <div class="card glass-panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">⚠ Deteksi Anomali</h2>
            <p class="card-subtitle">Siswa dengan Alpha/Terlambat berulang</p>
          </div>
          <button class="btn btn-sm" id="dashViewRekap">Lihat Rekap</button>
        </div>
        <div class="anomaly-list">
          ${anomalies.length
            ? anomalies.map((a) => `
                <div class="anomaly-item">
                  <div>
                    <div style="font-weight:700;font-size:0.9rem">${esc(a.name)}</div>
                    <div style="font-size:0.78rem;color:#fda4af">Kelas ${esc(a.class_name)} · NISN ${esc(a.nisn)}</div>
                  </div>
                  <div style="text-align:right;font-size:0.78rem;font-weight:700">
                    <div>${a.alpha_count}x Alpha</div>
                    <div style="color:#fcd34d">${a.late_count}x Telat</div>
                  </div>
                </div>
              `).join('')
            : '<div class="insight-item">Tidak ada anomali kehadiran beruntun terdeteksi dalam periode ini.</div>'
          }
        </div>
      </div>
    </section>

    <!-- Bottom Insights + Class Bar + Recent Feed -->
    <section class="dashboard-bot-row">
      <div class="card glass-panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">💡 Insight Pintar</h2>
            <p class="card-subtitle">Ringkasan otomatis kondisi presensi</p>
          </div>
        </div>
        <div class="insight-list">
          ${insights.map((txt) => `<div class="insight-item">${esc(txt)}</div>`).join('')}
        </div>
      </div>

      <div class="card glass-panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Kehadiran per Kelas</h2>
            <p class="card-subtitle">Persentase hadir hari ini</p>
          </div>
        </div>
        <div class="bar-chart-wrap">
          ${renderClassBarChart(classBreakdown)}
        </div>
      </div>

      <div class="card glass-panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Aktivitas Scan Terbaru</h2>
            <p class="card-subtitle">Log presensi hari ini</p>
          </div>
        </div>
        <div class="feed-list">
          ${recentScans.length
            ? recentScans.map((r) => `
                <div class="feed-item">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0">
                    <span class="avatar-circle" style="background:${esc(r.photo_color)}">${esc(getInitials(r.name))}</span>
                    <div style="min-width:0">
                      <div style="font-weight:600;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.name)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted)">${esc(r.class_name)} · ${esc(r.check_in_time || '-')}</div>
                    </div>
                  </div>
                  <span class="badge badge-${esc(r.status.toLowerCase())}">${esc(r.status)}</span>
                </div>
              `).join('')
            : '<div class="card-subtitle">Belum ada scan hari ini.</div>'
          }
        </div>
      </div>
    </section>
  `;

  document.getElementById('dashTrendRange')?.addEventListener('change', (e) => {
    selectedDays = Number(e.target.value) || 7;
    renderDashboardView(ctx);
  });
  document.getElementById('dashGoScan')?.addEventListener('click', () => ctx.navigate('scan-absen'));
  document.getElementById('dashViewRekap')?.addEventListener('click', () => ctx.navigate('rekap'));
}
