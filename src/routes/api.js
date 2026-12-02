import { URL } from 'node:url';
import QRCode from 'qrcode';
import { createHttpError } from '../services/attendanceService.js';

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Read and parse JSON request body safely.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
export function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(createHttpError(413, 'Ukuran payload melebihi batas 5 MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(createHttpError(400, 'Body JSON tidak valid.'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

/**
 * Send JSON HTTP response with CORS headers for split GitHub Pages + Backend deployments.
 */
export function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

/**
 * Route API requests under /api/*.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {import('../services/attendanceService.js').AttendanceService} service
 * @returns {Promise<boolean>} true if handled as API request
 */
export async function handleApiRequest(req, res, service) {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = parsedUrl.pathname;

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return true;
  }

  try {
    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, 200, { ok: true, data: { status: 'healthy', timestamp: new Date().toISOString() } });
      return true;
    }

    if (pathname === '/api/qr' && method === 'GET') {
      const text = (parsedUrl.searchParams.get('text') || '').trim();
      if (!text) {
        sendJson(res, 400, { ok: false, error: 'Parameter text wajib diisi.' });
        return true;
      }
      const dark = parsedUrl.searchParams.get('dark') || '#0f172a';
      const light = parsedUrl.searchParams.get('light') || '#ffffff';
      const svg = await QRCode.toString(text, {
        type: 'svg',
        margin: 1,
        width: 240,
        errorCorrectionLevel: 'M',
        color: { dark, light }
      });
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=86400'
      });
      res.end(svg);
      return true;
    }

    if (pathname === '/api/dashboard' && method === 'GET') {
      const days = Number(parsedUrl.searchParams.get('days') || '7');
      sendJson(res, 200, { ok: true, data: service.getDashboardData(days) });
      return true;
    }

    // School profile
    if (pathname === '/api/school') {
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, data: service.getSchoolProfile() });
        return true;
      }
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        sendJson(res, 200, { ok: true, data: service.updateSchoolProfile(body) });
        return true;
      }
    }

    // Students collection
    if (pathname === '/api/students') {
      if (method === 'GET') {
        const data = service.listStudents({
          search: parsedUrl.searchParams.get('search') || '',
          className: parsedUrl.searchParams.get('class_name') || '',
          status: parsedUrl.searchParams.get('status') || ''
        });
        sendJson(res, 200, { ok: true, data });
        return true;
      }
      if (method === 'POST') {
        const body = await readJsonBody(req);
        sendJson(res, 201, { ok: true, data: service.createStudent(body) });
        return true;
      }
    }

    if (pathname === '/api/students/import' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, data: service.importStudents(body.rows || body) });
      return true;
    }

    const studentMatch = pathname.match(/^\/api\/students\/(\d+)$/);
    if (studentMatch) {
      const id = Number(studentMatch[1]);
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        sendJson(res, 200, { ok: true, data: service.updateStudent(id, body) });
        return true;
      }
      if (method === 'DELETE') {
        sendJson(res, 200, { ok: true, data: service.deleteStudent(id) });
        return true;
      }
    }

    // Attendance & Rekap
    if (pathname === '/api/attendance/scan' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, data: service.scanAttendance(body) });
      return true;
    }

    if (pathname === '/api/attendance/manual' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, data: service.recordManualAttendance(body) });
      return true;
    }

    if (pathname === '/api/attendance/rekap' && method === 'GET') {
      const data = service.getRekap({
        dateFrom: parsedUrl.searchParams.get('date_from') || '',
        dateTo: parsedUrl.searchParams.get('date_to') || '',
        className: parsedUrl.searchParams.get('class_name') || '',
        status: parsedUrl.searchParams.get('status') || '',
        search: parsedUrl.searchParams.get('search') || ''
      });
      sendJson(res, 200, { ok: true, data });
      return true;
    }

    if (pathname === '/api/attendance/export' && method === 'GET') {
      const csv = service.exportRekapCsv({
        dateFrom: parsedUrl.searchParams.get('date_from') || '',
        dateTo: parsedUrl.searchParams.get('date_to') || '',
        className: parsedUrl.searchParams.get('class_name') || '',
        status: parsedUrl.searchParams.get('status') || '',
        search: parsedUrl.searchParams.get('search') || ''
      });
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="rekap-absensi.csv"',
        'Cache-Control': 'no-store'
      });
      res.end(`\uFEFF${csv}`);
      return true;
    }

    const attMatch = pathname.match(/^\/api\/attendance\/(\d+)$/);
    if (attMatch && method === 'DELETE') {
      sendJson(res, 200, { ok: true, data: service.deleteAttendanceLog(Number(attMatch[1])) });
      return true;
    }

    // Settings & Backup
    if (pathname === '/api/settings') {
      if (method === 'GET') {
        sendJson(res, 200, { ok: true, data: service.getSettings() });
        return true;
      }
      if (method === 'PUT') {
        const body = await readJsonBody(req);
        sendJson(res, 200, { ok: true, data: service.updateSettings(body) });
        return true;
      }
    }

    if (pathname === '/api/backup' && method === 'GET') {
      const backup = service.exportBackup();
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="backup-absensi-digital.json"',
        'Cache-Control': 'no-store'
      });
      res.end(JSON.stringify(backup, null, 2));
      return true;
    }

    if (pathname === '/api/backup/restore' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, data: service.restoreBackup(body) });
      return true;
    }

    // Reset
    if (pathname === '/api/reset' && method === 'GET') {
      sendJson(res, 200, { ok: true, data: service.getResetOverview() });
      return true;
    }

    if (pathname === '/api/reset' && method === 'POST') {
      const body = await readJsonBody(req);
      sendJson(res, 200, { ok: true, data: service.executeReset(body) });
      return true;
    }

    sendJson(res, 404, { ok: false, error: `Endpoint tidak ditemukan: ${method} ${pathname}` });
    return true;
  } catch (err) {
    const status = err.statusCode || 500;
    sendJson(res, status, {
      ok: false,
      error: err.message || 'Terjadi kesalahan internal pada server.'
    });
    return true;
  }
}
