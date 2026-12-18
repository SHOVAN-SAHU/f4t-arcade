import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sandboxRoot = __dirname;

const GAMES_PORT = 4173;
const HOST_PORT = 4174;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
};

function isInside(target, baseDir) {
  return target === baseDir || target.startsWith(baseDir + path.sep);
}

async function listAppPaths() {
  const apps = [];
  for (const group of ['games', 'templates']) {
    const dir = path.join(repoRoot, group);
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        try {
          await fs.access(path.join(dir, entry.name, 'index.html'));
          apps.push(`${group}/${entry.name}`);
        } catch {
          // Ignore folders without index.html
        }
      }
    } catch {
      // Group folder not created yet
    }
  }
  return apps.sort();
}

async function sendStatic(res, url, baseDir, pathname) {
  const rel = pathname.replace(/^\/+/, '');
  let target = path.resolve(baseDir, rel);

  if (!isInside(target, baseDir)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  try {
    let stat = await fs.stat(target);
    if (stat.isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(302, { Location: `${pathname}/${url.search}` });
        return res.end();
      }
      target = path.join(target, 'index.html');
      stat = await fs.stat(target);
    }

    const buf = await fs.readFile(target);
    const contentType = MIME[path.extname(target).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    });
    res.end(buf);
  } catch (err) {
    res.writeHead(err.code === 'ENOENT' ? 404 : 500);
    res.end(err.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
}

function parsePathname(req) {
  const url = new URL(req.url, 'http://localhost');
  try {
    return { url, pathname: decodeURIComponent(url.pathname) };
  } catch {
    return null;
  }
}

// Games origin (:4173) — separate origin from host to mimic production iframe isolation
http.createServer(async (req, res) => {
  const parsed = parsePathname(req);
  if (!parsed) {
    res.writeHead(400);
    return res.end('Bad URL');
  }
  const { url, pathname } = parsed;

  const allowed =
    pathname === '/games' ||
    pathname.startsWith('/games/') ||
    pathname === '/templates' ||
    pathname.startsWith('/templates/');

  if (!allowed) {
    res.writeHead(404);
    return res.end('Serve games from /games/<name>/ or /templates/<name>/');
  }

  await sendStatic(res, url, repoRoot, pathname);
}).listen(GAMES_PORT, () => {
  console.log(`Apps origin: http://localhost:${GAMES_PORT}/games/`);
});

// Mock Free4Talk parent origin (:4174)
http.createServer(async (req, res) => {
  const parsed = parsePathname(req);
  if (!parsed) {
    res.writeHead(400);
    return res.end('Bad URL');
  }
  const { url, pathname } = parsed;

  if (pathname === '/api/games') {
    const apps = await listAppPaths();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    return res.end(JSON.stringify({ apps }));
  }

  await sendStatic(res, url, sandboxRoot, pathname);
}).listen(HOST_PORT, () => {
  console.log(`Sandbox UI:  http://localhost:${HOST_PORT}/  <-- open this`);
});
