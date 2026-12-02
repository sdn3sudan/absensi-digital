import { esc } from '../api.js';

/**
 * Render a glowing SVG sparkline curve with gradient area fill.
 * @param {number[]} values
 * @param {string} strokeColor
 * @param {string} id
 */
export function renderSparkline(values, strokeColor = '#22d3ee', id = 'spk') {
  const safeVals = values.length ? values : [0, 0, 0, 0];
  const w = 120;
  const h = 42;
  const min = Math.min(...safeVals);
  const max = Math.max(...safeVals, min + 1);

  const pts = safeVals.map((v, i) => {
    const x = safeVals.length === 1 ? w / 2 : (i / (safeVals.length - 1)) * (w - 8) + 4;
    const y = h - 6 - ((v - min) / (max - min)) * (h - 14);
    return { x, y };
  });

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${h} L ${pts[0].x} ${h} Z`;

  return `
    <svg viewBox="0 0 ${w} ${h}" width="115" height="40" aria-hidden="true">
      <defs>
        <linearGradient id="area-${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.38" />
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#area-${id})" />
      <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" />
      <circle cx="${pts[pts.length - 1].x}" cy="${pts[pts.length - 1].y}" r="3.5" fill="#fff" stroke="${strokeColor}" stroke-width="2" />
    </svg>
  `;
}

/**
 * Render a neon circular progress ring gauge.
 */
export function renderRingGauge(percent, label, id, colorStart = '#22d3ee', colorEnd = '#6366f1') {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return `
    <div class="ring-item">
      <svg class="ring-svg" viewBox="0 0 72 72">
        <defs>
          <linearGradient id="ring-${id}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${colorStart}" />
            <stop offset="100%" stop-color="${colorEnd}" />
          </linearGradient>
        </defs>
        <circle cx="36" cy="36" r="${r}" fill="none" stroke="rgba(135,148,255,0.16)" stroke-width="7" />
        <circle
          cx="36" cy="36" r="${r}" fill="none"
          stroke="url(#ring-${id})" stroke-width="7" stroke-linecap="round"
          stroke-dasharray="${circ}" stroke-dashoffset="${offset}"
          transform="rotate(-90 36 36)"
        />
        <text x="36" y="40" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="800">${pct}%</text>
      </svg>
      <span class="ring-label">${esc(label)}</span>
    </div>
  `;
}

/**
 * Build smooth cubic-bezier SVG path through points.
 * @param {{ x: number, y: number }[]} points
 */
function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Render multi-series glowing spline wave chart for attendance trend.
 * @param {Array<{ label: string, date: string, hadir: number, terlambat: number, izinSakit: number }>} trend
 */
export function renderSplineTrendChart(trend) {
  if (!trend || !trend.length) {
    return '<div class="card-subtitle">Belum ada data tren kehadiran.</div>';
  }

  const w = 680;
  const h = 225;
  const padL = 38;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(
    4,
    ...trend.map((d) => Math.max(d.hadir, d.terlambat + d.izinSakit))
  );

  const toPoints = (keyFn) =>
    trend.map((item, idx) => {
      const x = trend.length === 1 ? padL + plotW / 2 : padL + (idx / (trend.length - 1)) * plotW;
      const val = keyFn(item);
      const y = padT + plotH - (val / maxVal) * plotH;
      return { x, y, val, label: item.label, date: item.date };
    });

  const hadirPts = toPoints((d) => d.hadir);
  const latePts = toPoints((d) => d.terlambat);
  const permitPts = toPoints((d) => d.izinSakit);

  const hadirPath = buildSmoothPath(hadirPts);
  const hadirArea = `${hadirPath} L ${hadirPts[hadirPts.length - 1].x} ${padT + plotH} L ${hadirPts[0].x} ${padT + plotH} Z`;
  const latePath = buildSmoothPath(latePts);
  const permitPath = buildSmoothPath(permitPts);

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
    const y = padT + plotH - frac * plotH;
    const label = Math.round(frac * maxVal);
    return `
      <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="rgba(135,148,255,0.12)" stroke-dasharray="4 4" />
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#7080ad" font-size="11">${label}</text>
    `;
  }).join('');

  const xLabels = hadirPts.map((pt, idx) => {
    const step = trend.length > 10 ? 2 : 1;
    if (idx % step !== 0 && idx !== hadirPts.length - 1) return '';
    return `<text x="${pt.x}" y="${h - 8}" text-anchor="middle" fill="#8ea0d0" font-size="11">${esc(pt.label)}</text>`;
  }).join('');

  const nodes = hadirPts.map((pt) => `
    <g>
      <circle cx="${pt.x}" cy="${pt.y}" r="4.5" fill="#22d3ee" stroke="#0c102d" stroke-width="2">
        <title>${esc(pt.date)}: Hadir ${pt.val}</title>
      </circle>
    </g>
  `).join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label="Grafik tren kehadiran">
      <defs>
        <linearGradient id="trendHadirFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0.02" />
        </linearGradient>
        <filter id="neonGlow" x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      ${gridLines}
      <path d="${hadirArea}" fill="url(#trendHadirFill)" />
      <path d="${permitPath}" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-dasharray="5 4" opacity="0.85" />
      <path d="${latePath}" fill="none" stroke="#ec4899" stroke-width="2.4" filter="url(#neonGlow)" />
      <path d="${hadirPath}" fill="none" stroke="#22d3ee" stroke-width="3" filter="url(#neonGlow)" />
      ${nodes}
      ${xLabels}
    </svg>
  `;
}

/**
 * Render glowing vertical bar chart per class.
 */
export function renderClassBarChart(classBreakdown) {
  if (!classBreakdown || !classBreakdown.length) {
    return '<div class="card-subtitle">Belum ada data kelas.</div>';
  }

  const w = 360;
  const h = 195;
  const padL = 24;
  const padR = 12;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const colW = plotW / classBreakdown.length;
  const barW = Math.min(34, colW * 0.56);

  const bars = classBreakdown.map((item, idx) => {
    const pct = item.total_siswa ? Math.round((item.hadir / item.total_siswa) * 100) : 0;
    const barH = Math.max(6, (pct / 100) * plotH);
    const x = padL + idx * colW + (colW - barW) / 2;
    const y = padT + plotH - barH;
    return `
      <g>
        <rect x="${x}" y="${padT}" width="${barW}" height="${plotH}" rx="8" fill="rgba(135,148,255,0.08)" />
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="8" fill="url(#classBarGrad)">
          <title>${esc(item.class_name)}: ${item.hadir}/${item.total_siswa} hadir (${pct}%)</title>
        </rect>
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" fill="#cbd5ff" font-size="10" font-weight="700">${pct}%</text>
        <text x="${x + barW / 2}" y="${h - 8}" text-anchor="middle" fill="#94a3c8" font-size="10">${esc(item.class_name)}</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="100%" role="img" aria-label="Grafik kehadiran per kelas">
      <defs>
        <linearGradient id="classBarGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#22d3ee" />
          <stop offset="55%" stop-color="#6366f1" />
          <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.55" />
        </linearGradient>
      </defs>
      ${bars}
    </svg>
  `;
}
