import { config } from './config.js';
import { RateLimiter, applySecurityHeaders } from './middleware/security.js';
import { handleApiRequest } from './routes/api.js';
import { SkillSwapService } from './services/skillswapService.js';
import { AppError, sendError, serveStatic } from './utils/http.js';
import { logger } from './utils/logger.js';

export function createApp(
  db,
  {
    publicDir = config.publicDir,
    authRateLimiter = new RateLimiter()
  } = {}
) {
  const service = new SkillSwapService(db);

  async function requestHandler(req, res) {
    const startedAt = Date.now();
    const url = new URL(req.url, 'http://localhost');
    const isApi = url.pathname.startsWith('/api/');

    applySecurityHeaders(res, { isApi });

    try {
      if (isApi) {
        const handled = await handleApiRequest(req, res, service, { authRateLimiter });
        if (!handled) {
          sendError(res, 404, `API endpoint not found: ${req.method} ${url.pathname}`);
        }
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        const served = serveStatic(req, res, publicDir);
        if (served) return;
      }

      sendError(res, 404, 'Not found');
    } catch (err) {
      if (err instanceof AppError) {
        sendError(res, err.status, err.message, err.details, err.code);
        return;
      }
      logger.error('Unhandled request error', {
        method: req.method,
        path: url.pathname,
        error: err.message
      });
      sendError(res, 500, 'Internal server error');
    } finally {
      logger.info('http_request', {
        method: req.method,
        path: url.pathname,
        status: res.statusCode,
        durationMs: Date.now() - startedAt
      });
    }
  }

  return { requestHandler, service, authRateLimiter };
}
