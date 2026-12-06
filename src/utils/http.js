import fs from 'node:fs';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const DEFAULT_CODES = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR'
};

export class AppError extends Error {
  constructor(status, message, details = null, code = null) {
    super(message);
    this.status = status;
    this.details = details;
    this.code = code || DEFAULT_CODES[status] || 'ERROR';
  }
}

export function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers
  });
  res.end(body);
}

export function sendError(res, status, message, details = null, code = null, headers = {}) {
  sendJson(
    res,
    status,
    {
      error: {
        code: code || DEFAULT_CODES[status] || 'ERROR',
        message,
        ...(details ? { details } : {})
      }
    },
    headers
  );
}

export function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new AppError(413, 'Request body too large'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new AppError(400, 'JSON request body must be an object'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new AppError(400, 'Invalid JSON request body'));
      }
    });

    req.on('error', (err) => {
      reject(new AppError(400, `Request stream error: ${err.message}`));
    });
  });
}

export function serveStatic(req, res, publicDir) {
  const url = new URL(req.url, 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';

  const resolvedPublic = path.resolve(publicDir);
  const targetPath = path.resolve(resolvedPublic, `.${pathname}`);

  if (!targetPath.startsWith(resolvedPublic)) {
    sendError(res, 403, 'Forbidden');
    return true;
  }

  let fileToServe = targetPath;
  if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
    if (!path.extname(pathname)) {
      fileToServe = path.join(resolvedPublic, 'index.html');
    } else {
      return false;
    }
  }

  if (!fs.existsSync(fileToServe)) {
    return false;
  }

  const ext = path.extname(fileToServe).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(fileToServe);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
  });
  res.end(content);
  return true;
}
