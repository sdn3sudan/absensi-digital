import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createDatabase } from './db/database.js';
import { AttendanceService } from './services/attendanceService.js';
import { handleApiRequest } from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

/**
 * Create an HTTP server instance wired to SQLite and AttendanceService.
 * @param {{ dbPath?: string, publicDir?: string }} [options]
 */
export function createAppServer(options = {}) {
  const dbPath = options.dbPath || path.join(ROOT_DIR, 'data', 'absensi.db');
  const publicDir = options.publicDir || PUBLIC_DIR;
  const db = createDatabase(dbPath);
  const service = new AttendanceService(db);

  const server = http.createServer(async (req, res) => {
    const handled = await handleApiRequest(req, res, service);
    if (handled) return;

    const reqUrl = new URL(req.url || '/', 'http://localhost');
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/') relPath = '/index.html';

    // Prevent path traversal outside publicDir
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(publicDir, safePath);

    if (!filePath.startsWith(publicDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA fallback to index.html for unknown non-file routes
      if (!path.extname(relPath)) {
        filePath = path.join(publicDir, 'index.html');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('close', () => {
    try {
      db.close();
    } catch {
      // ignore if already closed
    }
  });

  return { server, db, service };
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectExecution) {
  const port = Number(process.env.PORT || 3400);
  const { server } = createAppServer();
  server.listen(port, () => {
    console.log(`Absensi Digital berjalan di http://localhost:${port}`);
  });
}
