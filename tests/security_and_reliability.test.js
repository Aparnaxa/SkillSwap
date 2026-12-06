import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { createDatabase } from '../src/db/connection.js';
import { seedDatabase } from '../src/db/seed.js';
import { RateLimiter } from '../src/middleware/security.js';

class MockReq extends EventEmitter {
  constructor({ method, url, headers = {}, rawBody = null }) {
    super();
    this.method = method;
    this.url = url;
    this.headers = headers;
    this.socket = { remoteAddress: '127.0.0.1' };
    this._rawBody = rawBody;
  }

  start() {
    queueMicrotask(() => {
      if (this._rawBody !== null) {
        this.emit('data', Buffer.from(this._rawBody, 'utf8'));
      }
      this.emit('end');
    });
  }

  destroy() {}
}

class MockRes {
  constructor(resolve) {
    this.statusCode = 200;
    this.headers = {};
    this.chunks = [];
    this._resolve = resolve;
  }

  setHeader(name, value) {
    this.headers[name.toLowerCase()] = value;
  }

  writeHead(status, headers = {}) {
    this.statusCode = status;
    for (const [k, v] of Object.entries(headers)) {
      this.headers[k.toLowerCase()] = v;
    }
  }

  end(chunk) {
    if (chunk) this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const raw = Buffer.concat(this.chunks).toString('utf8');
    const ct = this.headers['content-type'] || '';
    const data = ct.includes('application/json') && raw ? JSON.parse(raw) : raw;
    this._resolve({ status: this.statusCode, headers: this.headers, data });
  }
}

function invoke(handler, pathUrl, { method = 'GET', body, rawBody, token, cookie, ip } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    if (cookie) headers.cookie = cookie;
    if (ip) headers['x-forwarded-for'] = ip;

    const serialized = rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : null;
    const req = new MockReq({ method, url: pathUrl, headers, rawBody: serialized });
    const res = new MockRes(resolve);
    Promise.resolve(handler(req, res)).catch(reject);
    req.start();
  });
}

describe('Security, Validation, Authorization & Reliability', () => {
  let db;
  let requestHandler;
  let limiter;

  before(() => {
    db = createDatabase(':memory:');
    seedDatabase(db);
    limiter = new RateLimiter({ windowMs: 60_000, max: 5 });
    ({ requestHandler } = createApp(db, { authRateLimiter: limiter }));
  });

  after(() => {
    db.close();
  });

  it('sets security headers on HTML and API responses and clears cookie on logout', async () => {
    const htmlRes = await invoke(requestHandler, '/');
    assert.equal(htmlRes.status, 200);
    assert.equal(htmlRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(htmlRes.headers['x-frame-options'], 'DENY');
    assert.ok(htmlRes.headers['content-security-policy']?.includes("script-src 'self'"));

    const apiRes = await invoke(requestHandler, '/api/health');
    assert.equal(apiRes.status, 200);
    assert.equal(apiRes.headers['x-content-type-options'], 'nosniff');

    const logoutRes = await invoke(requestHandler, '/api/auth/logout', { method: 'POST' });
    assert.equal(logoutRes.status, 200);
    assert.ok(logoutRes.headers['set-cookie']?.includes('Max-Age=0'));
  });

  it('rejects unauthenticated access to protected routes with 401', async () => {
    const endpoints = [
      ['PUT', '/api/profile'],
      ['POST', '/api/skills'],
      ['POST', '/api/wanted-skills'],
      ['GET', '/api/matches'],
      ['GET', '/api/swaps'],
      ['POST', '/api/swaps'],
      ['GET', '/api/credits/transactions']
    ];

    for (const [method, url] of endpoints) {
      const res = await invoke(requestHandler, url, { method, body: {} });
      assert.equal(res.status, 401, `${method} ${url} should return 401`);
      assert.equal(res.data.error.code, 'UNAUTHORIZED');
    }
  });

  it('validates malformed JSON, invalid IDs, and domain input bounds', async () => {
    const badJson = await invoke(requestHandler, '/api/auth/login', {
      method: 'POST',
      rawBody: '{bad-json'
    });
    assert.equal(badJson.status, 400);

    const arrayJson = await invoke(requestHandler, '/api/auth/login', {
      method: 'POST',
      rawBody: '[1,2,3]'
    });
    assert.equal(arrayJson.status, 400);

    const badSkillId = await invoke(requestHandler, '/api/skills/not-a-number');
    assert.equal(badSkillId.status, 400);

    const badReg = await invoke(requestHandler, '/api/auth/register', {
      method: 'POST',
      body: { name: 'A', email: 'invalid-email', password: '123' }
    });
    assert.equal(badReg.status, 400);

    const userRes = await invoke(requestHandler, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Val Tester', email: 'val@test.local', password: 'password123' }
    });
    assert.equal(userRes.status, 201);
    const token = userRes.data.token;

    const badSkill = await invoke(requestHandler, '/api/skills', {
      method: 'POST',
      token,
      body: {
        title: 'Hi',
        category: 'UnknownCategory',
        level: 'Beginner',
        format: 'Online',
        durationMinutes: 5,
        creditsCost: 99,
        description: 'Too short'
      }
    });
    assert.equal(badSkill.status, 400);
  });

  it('supports profile updates, public profiles, decline refunds, and unread tracking', async () => {
    const u1 = await invoke(requestHandler, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Mentor One', email: 'mentor1@test.local', password: 'password123' },
      ip: '10.0.0.10'
    });
    const u2 = await invoke(requestHandler, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Learner Two', email: 'learner2@test.local', password: 'password123' },
      ip: '10.0.0.11'
    });
    const u3 = await invoke(requestHandler, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Outsider Three', email: 'outsider3@test.local', password: 'password123' },
      ip: '10.0.0.12'
    });

    const t1 = u1.data.token;
    const t2 = u2.data.token;
    const t3 = u3.data.token;

    // Update profile
    const profUpdate = await invoke(requestHandler, '/api/profile', {
      method: 'PUT',
      token: t1,
      body: {
        name: 'Mentor One Updated',
        location: 'Berlin, Germany',
        bio: 'Teaching Node.js internals',
        availability: 'Weekends'
      }
    });
    assert.equal(profUpdate.status, 200);
    assert.equal(profUpdate.data.user.location, 'Berlin, Germany');

    const pubProf = await invoke(requestHandler, `/api/users/${u1.data.user.id}`);
    assert.equal(pubProf.status, 200);
    assert.equal(pubProf.data.user.name, 'Mentor One Updated');

    // Mentor creates 2-credit skill
    const sk = await invoke(requestHandler, '/api/skills', {
      method: 'POST',
      token: t1,
      body: {
        title: 'SQLite Performance Tuning',
        category: 'Development',
        level: 'Intermediate',
        format: 'Online',
        durationMinutes: 60,
        creditsCost: 2,
        description: 'Indexes, WAL mode, query plans, and transactions in SQLite.'
      }
    });
    const skillId = sk.data.skill.id;

    // Learner books -> credits 5 -> 3; note creates 1 unread message for mentor
    const book1 = await invoke(requestHandler, '/api/swaps', {
      method: 'POST',
      token: t2,
      body: {
        skillId,
        scheduledFor: '2026-12-25T15:00',
        format: 'Online',
        note: 'Can we cover WAL mode?'
      }
    });
    assert.equal(book1.status, 201);
    assert.equal(book1.data.user.credits, 3);
    const swap1Id = book1.data.swap.id;

    // Mentor sees 1 unread message
    const mentorMeBefore = await invoke(requestHandler, '/api/auth/me', { token: t1 });
    assert.equal(mentorMeBefore.data.unreadCount, 1);

    // Outsider cannot read messages or transition swap
    const outsiderMsgs = await invoke(requestHandler, `/api/swaps/${swap1Id}/messages`, { token: t3 });
    assert.equal(outsiderMsgs.status, 403);
    const outsiderPatch = await invoke(requestHandler, `/api/swaps/${swap1Id}/status`, {
      method: 'PATCH',
      token: t3,
      body: { status: 'accepted' }
    });
    assert.equal(outsiderPatch.status, 403);

    // Mentor reads messages -> unread resets to 0
    const mentorMsgs = await invoke(requestHandler, `/api/swaps/${swap1Id}/messages`, { token: t1 });
    assert.equal(mentorMsgs.status, 200);
    assert.equal(mentorMsgs.data.messages.length, 1);
    const mentorMeAfter = await invoke(requestHandler, '/api/auth/me', { token: t1 });
    assert.equal(mentorMeAfter.data.unreadCount, 0);

    // Mentor declines -> learner refunded back to 5 credits
    const declineRes = await invoke(requestHandler, `/api/swaps/${swap1Id}/status`, {
      method: 'PATCH',
      token: t1,
      body: { status: 'declined' }
    });
    assert.equal(declineRes.status, 200);
    assert.equal(declineRes.data.swap.status, 'declined');

    const learnerAfterDecline = await invoke(requestHandler, '/api/auth/me', { token: t2 });
    assert.equal(learnerAfterDecline.data.user.credits, 5);
  });

  it('enforces auth rate limiting with 429 and Retry-After', async () => {
    limiter.reset();
    for (let i = 0; i < 5; i += 1) {
      const attempt = await invoke(requestHandler, '/api/auth/login', {
        method: 'POST',
        body: { email: 'maya@skillswap.demo', password: 'wrong' },
        ip: '198.51.100.77'
      });
      assert.equal(attempt.status, 401);
    }

    const blocked = await invoke(requestHandler, '/api/auth/login', {
      method: 'POST',
      body: { email: 'maya@skillswap.demo', password: 'wrong' },
      ip: '198.51.100.77'
    });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.error.code, 'RATE_LIMITED');
    assert.ok(Number(blocked.headers['retry-after']) >= 1);
  });

  it('persists data to a file-backed SQLite database across reopen', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillswap-persist-'));
    const dbFile = path.join(tmpDir, 'test-persist.db');

    try {
      const db1 = createDatabase(dbFile);
      const app1 = createApp(db1);
      const reg = await invoke(app1.requestHandler, '/api/auth/register', {
        method: 'POST',
        body: { name: 'Persist User', email: 'persist@test.local', password: 'password123' }
      });
      assert.equal(reg.status, 201);
      await invoke(app1.requestHandler, '/api/skills', {
        method: 'POST',
        token: reg.data.token,
        body: {
          title: 'Persisted Workshop',
          category: 'Development',
          level: 'Beginner',
          format: 'Online',
          durationMinutes: 45,
          creditsCost: 1,
          description: 'Verifies SQLite file durability across restarts.'
        }
      });
      db1.close();

      // Reopen the same SQLite file
      const db2 = createDatabase(dbFile);
      const app2 = createApp(db2);
      const list = await invoke(app2.requestHandler, '/api/skills?q=Persisted');
      assert.equal(list.status, 200);
      assert.equal(list.data.skills.length, 1);
      assert.equal(list.data.skills[0].title, 'Persisted Workshop');
      db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
