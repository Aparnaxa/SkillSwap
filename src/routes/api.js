import { config } from '../config.js';
import { getClientIp } from '../middleware/security.js';
import { parseCookies, verifySessionToken } from '../utils/auth.js';
import { AppError, readJsonBody, sendJson } from '../utils/http.js';
import { parsePositiveIntId } from '../utils/validators.js';

const COOKIE_NAME = 'skillswap_token';

function isSecureRequest(req) {
  return config.isProduction || req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
}

function buildSessionCookie(req, token, maxAgeSeconds) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function getAuthenticatedUserId(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token, config.sessionSecret);
    if (payload) return Number(payload.sub);
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    const payload = verifySessionToken(cookies[COOKIE_NAME], config.sessionSecret);
    if (payload) return Number(payload.sub);
  }
  return null;
}

function requireAuth(req, service) {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    throw new AppError(401, 'Authentication required. Please sign in.');
  }
  const user = service.getUserById(userId);
  if (!user) {
    throw new AppError(401, 'Session user no longer exists');
  }
  return user;
}

function enforceAuthRateLimit(req, res, authRateLimiter, action) {
  if (!authRateLimiter) return;
  const key = `${action}:${getClientIp(req)}`;
  const check = authRateLimiter.check(key);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSeconds));
    throw new AppError(
      429,
      `Too many ${action} attempts. Please try again in ${check.retryAfterSeconds} seconds.`
    );
  }
}

export async function handleApiRequest(req, res, service, { authRateLimiter } = {}) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const method = req.method.toUpperCase();

  // Health & platform metadata
  if (method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, { status: 'ok', env: config.env, timestamp: new Date().toISOString() });
    return true;
  }

  if (method === 'GET' && pathname === '/api/meta') {
    sendJson(res, 200, service.getPlatformMeta());
    return true;
  }

  // Auth routes
  if (method === 'GET' && pathname === '/api/auth/demo-users') {
    sendJson(res, 200, { users: service.getDemoUsers() });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    enforceAuthRateLimit(req, res, authRateLimiter, 'register');
    const body = await readJsonBody(req);
    const result = service.register(body);
    sendJson(res, 201, result, {
      'Set-Cookie': buildSessionCookie(req, result.token, config.sessionTtlSeconds)
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    enforceAuthRateLimit(req, res, authRateLimiter, 'login');
    const body = await readJsonBody(req);
    const result = service.login(body);
    sendJson(res, 200, result, {
      'Set-Cookie': buildSessionCookie(req, result.token, config.sessionTtlSeconds)
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': buildSessionCookie(req, '', 0) }
    );
    return true;
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      sendJson(res, 200, { user: null });
      return true;
    }
    const user = service.getUserById(userId);
    if (!user) {
      sendJson(res, 200, { user: null });
      return true;
    }
    const profile = service.getPublicProfile(user.id);
    const unreadCount = service.getUnreadCount(user.id);
    sendJson(res, 200, {
      user,
      unreadCount,
      stats: profile.stats,
      offeredSkills: profile.offeredSkills,
      wantedSkills: profile.wantedSkills
    });
    return true;
  }

  // Profile routes
  if (method === 'PUT' && pathname === '/api/profile') {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const updated = service.updateProfile(user.id, body);
    sendJson(res, 200, { user: updated });
    return true;
  }

  const userProfileMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (method === 'GET' && userProfileMatch) {
    const profile = service.getPublicProfile(parsePositiveIntId(userProfileMatch[1], 'member ID'));
    sendJson(res, 200, profile);
    return true;
  }

  // Skills routes
  if (method === 'GET' && pathname === '/api/skills') {
    const rawUserId = url.searchParams.get('userId');
    const skills = service.listSkills({
      q: url.searchParams.get('q') || '',
      category: url.searchParams.get('category') || 'All',
      level: url.searchParams.get('level') || 'All',
      format: url.searchParams.get('format') || 'All',
      maxCredits: url.searchParams.get('maxCredits') || '',
      sort: url.searchParams.get('sort') || 'rating',
      userId: rawUserId ? parsePositiveIntId(rawUserId, 'user ID') : ''
    });
    sendJson(res, 200, { skills });
    return true;
  }

  if (method === 'POST' && pathname === '/api/skills') {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const skill = service.createSkill(user.id, body);
    sendJson(res, 201, { skill });
    return true;
  }

  const skillIdMatch = pathname.match(/^\/api\/skills\/([^/]+)$/);
  if (skillIdMatch) {
    const skillId = parsePositiveIntId(skillIdMatch[1], 'skill ID');
    if (method === 'GET') {
      const skill = service.getSkillById(skillId);
      sendJson(res, 200, { skill });
      return true;
    }
    if (method === 'PUT') {
      const user = requireAuth(req, service);
      const body = await readJsonBody(req);
      const skill = service.updateSkill(user.id, skillId, body);
      sendJson(res, 200, { skill });
      return true;
    }
    if (method === 'DELETE') {
      const user = requireAuth(req, service);
      const result = service.deleteSkill(user.id, skillId);
      sendJson(res, 200, result);
      return true;
    }
  }

  // Wanted skills routes
  if (method === 'POST' && pathname === '/api/wanted-skills') {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const wantedSkill = service.addWantedSkill(user.id, body);
    sendJson(res, 201, { wantedSkill });
    return true;
  }

  const wantedIdMatch = pathname.match(/^\/api\/wanted-skills\/([^/]+)$/);
  if (method === 'DELETE' && wantedIdMatch) {
    const user = requireAuth(req, service);
    const result = service.deleteWantedSkill(user.id, parsePositiveIntId(wantedIdMatch[1], 'wanted skill ID'));
    sendJson(res, 200, result);
    return true;
  }

  // Smart matching
  if (method === 'GET' && pathname === '/api/matches') {
    const user = requireAuth(req, service);
    const matches = service.getMatchesForUser(user.id);
    sendJson(res, 200, { matches });
    return true;
  }

  // Swaps routes
  if (method === 'GET' && pathname === '/api/swaps') {
    const user = requireAuth(req, service);
    const swaps = service.listSwapsForUser(user.id, {
      role: url.searchParams.get('role') || 'all',
      status: url.searchParams.get('status') || 'all'
    });
    sendJson(res, 200, { swaps });
    return true;
  }

  if (method === 'POST' && pathname === '/api/swaps') {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const swap = service.createSwap(user.id, body);
    const updatedUser = service.getUserById(user.id);
    sendJson(res, 201, { swap, user: updatedUser });
    return true;
  }

  const swapStatusMatch = pathname.match(/^\/api\/swaps\/([^/]+)\/status$/);
  if (method === 'PATCH' && swapStatusMatch) {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const swap = service.updateSwapStatus(
      user.id,
      parsePositiveIntId(swapStatusMatch[1], 'swap ID'),
      body.status
    );
    const updatedUser = service.getUserById(user.id);
    sendJson(res, 200, { swap, user: updatedUser });
    return true;
  }

  const swapMessagesMatch = pathname.match(/^\/api\/swaps\/([^/]+)\/messages$/);
  if (swapMessagesMatch) {
    const swapId = parsePositiveIntId(swapMessagesMatch[1], 'swap ID');
    if (method === 'GET') {
      const user = requireAuth(req, service);
      const messages = service.listMessages(user.id, swapId);
      sendJson(res, 200, { messages });
      return true;
    }
    if (method === 'POST') {
      const user = requireAuth(req, service);
      const body = await readJsonBody(req);
      const message = service.sendMessage(user.id, swapId, body.body);
      sendJson(res, 201, { message });
      return true;
    }
  }

  const swapReviewMatch = pathname.match(/^\/api\/swaps\/([^/]+)\/reviews$/);
  if (method === 'POST' && swapReviewMatch) {
    const user = requireAuth(req, service);
    const body = await readJsonBody(req);
    const review = service.createReview(
      user.id,
      parsePositiveIntId(swapReviewMatch[1], 'swap ID'),
      body
    );
    sendJson(res, 201, { review });
    return true;
  }

  // Credit ledger
  if (method === 'GET' && pathname === '/api/credits/transactions') {
    const user = requireAuth(req, service);
    const transactions = service.getCreditTransactions(user.id);
    sendJson(res, 200, { transactions, balance: user.credits });
    return true;
  }

  return false;
}
