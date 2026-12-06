import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { createDatabase } from '../src/db/connection.js';
import { DEMO_PASSWORD, seedDatabase } from '../src/db/seed.js';

let db;
let requestHandler;

class MockReq extends EventEmitter {
  constructor({ method, url, headers = {}, body }) {
    super();
    this.method = method;
    this.url = url;
    this.headers = headers;
    this._body = body;
  }

  start() {
    queueMicrotask(() => {
      if (this._body !== undefined) {
        this.emit('data', Buffer.from(JSON.stringify(this._body), 'utf8'));
      }
      this.emit('end');
    });
  }

  destroy() {
    // no-op for mock stream
  }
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

function apiCall(path, { method = 'GET', body, token, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = `Bearer ${token}`;
    if (cookie) headers.cookie = cookie;

    const req = new MockReq({ method, url: path, headers, body });
    const res = new MockRes(resolve);
    Promise.resolve(requestHandler(req, res)).catch(reject);
    req.start();
  });
}

before(() => {
  db = createDatabase(':memory:');
  seedDatabase(db);
  ({ requestHandler } = createApp(db));
});

after(() => {
  db.close();
});

describe('SkillSwap API & SQLite Integration', () => {
  let aliceToken;
  let bobToken;
  let bobUser;
  let aliceSkillId;

  it('serves static SPA assets and protects against directory traversal', async () => {
    const indexRes = await apiCall('/');
    assert.equal(indexRes.status, 200);
    assert.ok(indexRes.data.includes('<title>SkillSwap'));

    const cssRes = await apiCall('/css/styles.css');
    assert.equal(cssRes.status, 200);
    assert.ok(cssRes.headers['content-type'].includes('text/css'));

    const traversal = await apiCall('/../package.json');
    assert.ok([403, 404].includes(traversal.status));
  });

  it('serves health check and seeded platform metadata', async () => {
    const health = await apiCall('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    const meta = await apiCall('/api/meta');
    assert.equal(meta.status, 200);
    assert.equal(meta.data.stats.members, 8);
    assert.equal(meta.data.stats.activeSkills, 16);
    assert.ok(meta.data.categories.includes('Development'));
  });

  it('registers new users with 5 welcome credits and prevents duplicate emails', async () => {
    const regAlice = await apiCall('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Tester',
        email: 'alice@test.local',
        password: 'secret123',
        location: 'Denver, CO'
      }
    });
    assert.equal(regAlice.status, 201);
    assert.equal(regAlice.data.user.credits, 5);
    assert.ok(regAlice.data.token);
    assert.ok(regAlice.headers['set-cookie']?.includes('skillswap_token='));
    aliceToken = regAlice.data.token;

    const dup = await apiCall('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Alice Dup',
        email: 'ALICE@test.local',
        password: 'secret123'
      }
    });
    assert.equal(dup.status, 409);

    const regBob = await apiCall('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Bob Builder',
        email: 'bob@test.local',
        password: 'secret123'
      }
    });
    assert.equal(regBob.status, 201);
    bobToken = regBob.data.token;
    bobUser = regBob.data.user;

    const txRes = await apiCall('/api/credits/transactions', { token: aliceToken });
    assert.equal(txRes.status, 200);
    assert.equal(txRes.data.balance, 5);
    assert.equal(txRes.data.transactions[0].type, 'welcome_bonus');
  });

  it('authenticates seeded demo users and rejects bad passwords', async () => {
    const bad = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { email: 'maya@skillswap.demo', password: 'wrongpassword' }
    });
    assert.equal(bad.status, 401);

    const good = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { email: 'maya@skillswap.demo', password: DEMO_PASSWORD }
    });
    assert.equal(good.status, 200);
    assert.equal(good.data.user.name, 'Maya Lin');
  });

  it('supports skill CRUD, filtering, and ownership checks', async () => {
    const createRes = await apiCall('/api/skills', {
      method: 'POST',
      token: aliceToken,
      body: {
        title: 'Rust CLI Tooling Workshop',
        category: 'Development',
        level: 'Intermediate',
        format: 'Online',
        durationMinutes: 60,
        creditsCost: 2,
        description: 'Build fast command line utilities in Rust with clap and proper error handling.',
        tags: ['Rust', 'CLI', 'Systems']
      }
    });
    assert.equal(createRes.status, 201);
    aliceSkillId = createRes.data.skill.id;

    const searchRes = await apiCall('/api/skills?q=Rust&category=Development');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.skills.some((s) => s.id === aliceSkillId));

    const forbiddenEdit = await apiCall(`/api/skills/${aliceSkillId}`, {
      method: 'PUT',
      token: bobToken,
      body: { title: 'Hijacked Skill' }
    });
    assert.equal(forbiddenEdit.status, 403);

    const validEdit = await apiCall(`/api/skills/${aliceSkillId}`, {
      method: 'PUT',
      token: aliceToken,
      body: { creditsCost: 2, level: 'Beginner' }
    });
    assert.equal(validEdit.status, 200);
    assert.equal(validEdit.data.skill.level, 'Beginner');
  });

  it('computes mutual smart matches from offered and wanted skills', async () => {
    await apiCall('/api/wanted-skills', {
      method: 'POST',
      token: aliceToken,
      body: { title: 'Conversational Spanish', category: 'Languages', targetLevel: 'Beginner' }
    });

    const matchesRes = await apiCall('/api/matches', { token: aliceToken });
    assert.equal(matchesRes.status, 200);
    assert.ok(matchesRes.data.matches.some((m) => m.skill.category === 'Languages'));

    await apiCall('/api/skills', {
      method: 'POST',
      token: bobToken,
      body: {
        title: 'Sourdough Starter Basics',
        category: 'Lifestyle & Cooking',
        level: 'Beginner',
        format: 'Online',
        durationMinutes: 60,
        creditsCost: 1,
        description: 'Everything needed to keep an active starter and bake weekly loaves.',
        tags: ['Sourdough', 'Baking']
      }
    });
    await apiCall('/api/wanted-skills', {
      method: 'POST',
      token: bobToken,
      body: { title: 'Rust CLI Tooling', category: 'Development', targetLevel: 'Beginner' }
    });
    await apiCall('/api/wanted-skills', {
      method: 'POST',
      token: aliceToken,
      body: { title: 'Sourdough Baking', category: 'Lifestyle & Cooking', targetLevel: 'Beginner' }
    });

    const bobMatches = await apiCall('/api/matches', { token: bobToken });
    const mutual = bobMatches.data.matches.find((m) => m.skill.id === aliceSkillId);
    assert.ok(mutual);
    assert.equal(mutual.isMutual, true);
  });

  it('enforces atomic credit escrow, refund on cancel, payout on completion, messaging, and reviews', async () => {
    const selfBook = await apiCall('/api/swaps', {
      method: 'POST',
      token: aliceToken,
      body: {
        skillId: aliceSkillId,
        scheduledFor: '2026-12-20T18:00',
        format: 'Online',
        note: 'Self test'
      }
    });
    assert.equal(selfBook.status, 400);

    const createSwap1 = await apiCall('/api/swaps', {
      method: 'POST',
      token: bobToken,
      body: {
        skillId: aliceSkillId,
        scheduledFor: '2026-12-20T18:00',
        format: 'Online',
        note: 'Looking forward to learning Rust!'
      }
    });
    assert.equal(createSwap1.status, 201);
    assert.equal(createSwap1.data.user.credits, 3);
    const swap1Id = createSwap1.data.swap.id;

    const cancelSwap1 = await apiCall(`/api/swaps/${swap1Id}/status`, {
      method: 'PATCH',
      token: bobToken,
      body: { status: 'cancelled' }
    });
    assert.equal(cancelSwap1.status, 200);
    assert.equal(cancelSwap1.data.user.credits, 5);

    const createSwap2 = await apiCall('/api/swaps', {
      method: 'POST',
      token: bobToken,
      body: {
        skillId: aliceSkillId,
        scheduledFor: '2026-12-21T18:00',
        format: 'Online',
        note: 'Second booking!'
      }
    });
    assert.equal(createSwap2.status, 201);
    const swap2Id = createSwap2.data.swap.id;

    const bobAccept = await apiCall(`/api/swaps/${swap2Id}/status`, {
      method: 'PATCH',
      token: bobToken,
      body: { status: 'accepted' }
    });
    assert.equal(bobAccept.status, 403);

    const aliceAccept = await apiCall(`/api/swaps/${swap2Id}/status`, {
      method: 'PATCH',
      token: aliceToken,
      body: { status: 'accepted' }
    });
    assert.equal(aliceAccept.status, 200);
    assert.equal(aliceAccept.data.swap.status, 'accepted');

    const sendMsg = await apiCall(`/api/swaps/${swap2Id}/messages`, {
      method: 'POST',
      token: aliceToken,
      body: { body: 'Here is our session link!' }
    });
    assert.equal(sendMsg.status, 201);

    const listMsg = await apiCall(`/api/swaps/${swap2Id}/messages`, { token: bobToken });
    assert.equal(listMsg.status, 200);
    assert.equal(listMsg.data.messages.length, 2);

    const completeSwap = await apiCall(`/api/swaps/${swap2Id}/status`, {
      method: 'PATCH',
      token: bobToken,
      body: { status: 'completed' }
    });
    assert.equal(completeSwap.status, 200);
    assert.equal(completeSwap.data.swap.status, 'completed');

    const aliceMe = await apiCall('/api/auth/me', { token: aliceToken });
    assert.equal(aliceMe.data.user.credits, 7);

    const reviewRes = await apiCall(`/api/swaps/${swap2Id}/reviews`, {
      method: 'POST',
      token: bobToken,
      body: { rating: 5, comment: 'Crystal clear Rust walkthrough!' }
    });
    assert.equal(reviewRes.status, 201);

    const dupReview = await apiCall(`/api/swaps/${swap2Id}/reviews`, {
      method: 'POST',
      token: bobToken,
      body: { rating: 4, comment: 'Duplicate' }
    });
    assert.equal(dupReview.status, 409);

    const skillDetail = await apiCall(`/api/skills/${aliceSkillId}`);
    assert.equal(skillDetail.data.skill.avgRating, 5);
    assert.equal(skillDetail.data.skill.reviewCount, 1);

    const delRes = await apiCall(`/api/skills/${aliceSkillId}`, {
      method: 'DELETE',
      token: aliceToken
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.archived, true);
  });

  it('prevents over-spending credits and allows 0-credit mutual barter', async () => {
    const bobSkills = await apiCall(`/api/skills?userId=${bobUser.id}`);
    const bobSkillId = bobSkills.data.skills[0].id;

    const expensive = await apiCall('/api/skills', {
      method: 'POST',
      token: aliceToken,
      body: {
        title: 'Deep Systems Architecture Review',
        category: 'Development',
        level: 'Advanced',
        format: 'Online',
        durationMinutes: 90,
        creditsCost: 4,
        description: 'Comprehensive architecture review covering concurrency, caching, and SQLite tuning.'
      }
    });
    assert.equal(expensive.status, 201);

    const insufficient = await apiCall('/api/swaps', {
      method: 'POST',
      token: bobToken,
      body: {
        skillId: expensive.data.skill.id,
        scheduledFor: '2026-12-22T18:00',
        format: 'Online'
      }
    });
    assert.equal(insufficient.status, 400);

    const barter = await apiCall('/api/swaps', {
      method: 'POST',
      token: bobToken,
      body: {
        skillId: expensive.data.skill.id,
        offeredSkillId: bobSkillId,
        scheduledFor: '2026-12-22T18:00',
        format: 'Online',
        note: 'Trading sourdough baking for architecture review!'
      }
    });
    assert.equal(barter.status, 201);
    assert.equal(barter.data.swap.creditsAmount, 0);
    assert.equal(barter.data.user.credits, 3);
  });
});
