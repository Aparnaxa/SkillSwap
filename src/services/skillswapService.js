import { config } from '../config.js';
import { withTransaction } from '../db/connection.js';
import { createSessionToken, hashPassword, verifyPassword } from '../utils/auth.js';
import { AppError } from '../utils/http.js';
import {
  AVATAR_COLORS,
  CATEGORIES,
  FORMATS,
  LEVELS,
  parsePositiveIntId,
  parseTags,
  validateProfileUpdate,
  validateRegistration,
  validateReviewPayload,
  validateSkillPayload,
  validateSwapPayload,
  validateWantedSkillPayload
} from '../utils/validators.js';

export { AVATAR_COLORS, CATEGORIES, FORMATS, LEVELS };

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    bio: row.bio,
    location: row.location,
    timezone: row.timezone,
    availability: row.availability,
    avatarColor: row.avatar_color,
    credits: row.credits,
    createdAt: row.created_at
  };
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function formatSkillRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    category: row.category,
    level: row.level,
    format: row.format,
    durationMinutes: row.duration_minutes,
    creditsCost: row.credits_cost,
    description: row.description,
    tags: parseTags(row.tags),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    avgRating: row.avg_rating !== null && row.avg_rating !== undefined ? Number(Number(row.avg_rating).toFixed(1)) : null,
    reviewCount: Number(row.review_count || 0),
    completedCount: Number(row.completed_count || 0),
    owner: row.owner_name
      ? {
          id: row.user_id,
          name: row.owner_name,
          location: row.owner_location || '',
          timezone: row.owner_timezone || 'UTC',
          availability: row.owner_availability || '',
          avatarColor: row.owner_avatar_color || '#4F46E5'
        }
      : undefined
  };
}

export class SkillSwapService {
  constructor(db) {
    this.db = db;
  }

  getPlatformMeta() {
    const stats = this.db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM users) AS members,
        (SELECT COUNT(*) FROM skills WHERE is_active = 1) AS activeSkills,
        (SELECT COUNT(*) FROM swaps WHERE status = 'completed') AS completedSwaps,
        (SELECT COALESCE(SUM(credits_amount), 0) FROM swaps WHERE status = 'completed') AS creditsExchanged
    `).get();

    const categoryRows = this.db.prepare(`
      SELECT category, COUNT(*) AS count
      FROM skills
      WHERE is_active = 1
      GROUP BY category
      ORDER BY count DESC
    `).all();

    return {
      categories: CATEGORIES,
      levels: LEVELS,
      formats: FORMATS,
      avatarColors: AVATAR_COLORS,
      stats: {
        members: Number(stats.members),
        activeSkills: Number(stats.activeSkills),
        completedSwaps: Number(stats.completedSwaps),
        creditsExchanged: Number(stats.creditsExchanged)
      },
      categoryCounts: categoryRows.map((r) => ({ category: r.category, count: Number(r.count) }))
    };
  }

  getDemoUsers() {
    const rows = this.db.prepare(`
      SELECT
        u.id, u.name, u.email, u.location, u.avatar_color, u.credits,
        (SELECT COUNT(*) FROM skills s WHERE s.user_id = u.id AND s.is_active = 1) AS offered_count
      FROM users u
      WHERE u.email LIKE '%@skillswap.demo'
      ORDER BY u.id ASC
    `).all();

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      location: r.location,
      avatarColor: r.avatar_color,
      credits: r.credits,
      offeredCount: Number(r.offered_count)
    }));
  }

  register(payload) {
    const { name, email, password, bio, location, timezone, availability, avatarColor } =
      validateRegistration(payload);

    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new AppError(409, 'An account with this email already exists');
    }

    const passwordHash = hashPassword(password);

    const user = withTransaction(this.db, () => {
      const info = this.db.prepare(`
        INSERT INTO users (name, email, password_hash, bio, location, timezone, availability, avatar_color, credits)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, email, passwordHash, bio, location, timezone, availability, avatarColor, config.welcomeCredits);

      const userId = Number(info.lastInsertRowid);
      this.db.prepare(`
        INSERT INTO credit_transactions (user_id, swap_id, amount, balance_after, type, description)
        VALUES (?, NULL, ?, ?, 'welcome_bonus', ?)
      `).run(userId, config.welcomeCredits, config.welcomeCredits, 'Welcome bonus credits for joining SkillSwap');

      const created = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      return sanitizeUser(created);
    });

    const token = createSessionToken(user.id);
    return { user, token };
  }

  login({ email, password } = {}) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const pwd = String(password || '');
    if (!normalizedEmail || !pwd) {
      throw new AppError(400, 'Email and password are required');
    }

    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!row || !verifyPassword(pwd, row.password_hash)) {
      throw new AppError(401, 'Invalid email or password');
    }

    const user = sanitizeUser(row);
    const token = createSessionToken(user.id);
    return { user, token };
  }

  getUserById(userId) {
    const id = parsePositiveIntId(userId, 'user ID');
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return null;
    return sanitizeUser(row);
  }

  getPublicProfile(userId) {
    const id = parsePositiveIntId(userId, 'member ID');
    const userRow = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!userRow) {
      throw new AppError(404, 'Member not found');
    }

    const offeredSkills = this.listSkills({ userId: id, includeInactive: false });
    const wantedRows = this.db.prepare(`
      SELECT id, user_id, title, category, target_level, notes, created_at
      FROM wanted_skills
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
    `).all(id);

    const reviewRows = this.db.prepare(`
      SELECT
        r.id, r.swap_id, r.skill_id, r.rating, r.comment, r.created_at,
        u.id AS reviewer_id, u.name AS reviewer_name, u.avatar_color AS reviewer_avatar_color,
        s.title AS skill_title
      FROM reviews r
      JOIN users u ON u.id = r.reviewer_id
      JOIN skills s ON s.id = r.skill_id
      WHERE r.reviewee_id = ?
      ORDER BY r.created_at DESC, r.id DESC
    `).all(id);

    const stats = this.db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM swaps WHERE (provider_id = ? OR requester_id = ?) AND status = 'completed') AS completed_sessions,
        (SELECT COUNT(*) FROM swaps WHERE provider_id = ? AND status = 'completed') AS sessions_taught,
        (SELECT AVG(rating) FROM reviews WHERE reviewee_id = ?) AS avg_rating,
        (SELECT COUNT(*) FROM reviews WHERE reviewee_id = ?) AS review_count
    `).get(id, id, id, id, id);

    return {
      user: sanitizeUser(userRow),
      stats: {
        completedSessions: Number(stats.completed_sessions || 0),
        sessionsTaught: Number(stats.sessions_taught || 0),
        avgRating: stats.avg_rating !== null ? Number(Number(stats.avg_rating).toFixed(1)) : null,
        reviewCount: Number(stats.review_count || 0)
      },
      offeredSkills,
      wantedSkills: wantedRows.map((w) => ({
        id: w.id,
        userId: w.user_id,
        title: w.title,
        category: w.category,
        targetLevel: w.target_level,
        notes: w.notes,
        createdAt: w.created_at
      })),
      reviews: reviewRows.map((r) => ({
        id: r.id,
        swapId: r.swap_id,
        skillId: r.skill_id,
        skillTitle: r.skill_title,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.created_at,
        reviewer: {
          id: r.reviewer_id,
          name: r.reviewer_name,
          avatarColor: r.reviewer_avatar_color
        }
      }))
    };
  }

  updateProfile(userId, payload) {
    const existing = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!existing) throw new AppError(404, 'User not found');

    const { name, bio, location, timezone, availability, avatarColor } =
      validateProfileUpdate(payload, existing);

    this.db.prepare(`
      UPDATE users
      SET name = ?, bio = ?, location = ?, timezone = ?, availability = ?, avatar_color = ?
      WHERE id = ?
    `).run(name, bio, location, timezone, availability, avatarColor, userId);

    return this.getUserById(userId);
  }

  listSkills(filters = {}) {
    const conditions = [];
    const params = [];

    if (!filters.includeInactive) {
      conditions.push('s.is_active = 1');
    }
    if (filters.userId) {
      conditions.push('s.user_id = ?');
      params.push(parsePositiveIntId(filters.userId, 'user ID'));
    }
    if (filters.category && filters.category !== 'All') {
      conditions.push('s.category = ?');
      params.push(filters.category);
    }
    if (filters.level && filters.level !== 'All') {
      conditions.push('s.level = ?');
      params.push(filters.level);
    }
    if (filters.format && filters.format !== 'All') {
      conditions.push('s.format = ?');
      params.push(filters.format);
    }
    if (filters.maxCredits !== undefined && filters.maxCredits !== '') {
      const maxC = Number(filters.maxCredits);
      if (Number.isInteger(maxC) && maxC > 0) {
        conditions.push('s.credits_cost <= ?');
        params.push(maxC);
      }
    }
    if (filters.q && String(filters.q).trim()) {
      const pattern = `%${String(filters.q).trim().toLowerCase()}%`;
      conditions.push('(LOWER(s.title) LIKE ? OR LOWER(s.description) LIKE ? OR LOWER(s.tags) LIKE ? OR LOWER(u.name) LIKE ?)');
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderClause = 'ORDER BY COALESCE(avg_rating, 0) DESC, review_count DESC, s.id DESC';
    switch (filters.sort) {
      case 'newest':
        orderClause = 'ORDER BY s.created_at DESC, s.id DESC';
        break;
      case 'credits_asc':
        orderClause = 'ORDER BY s.credits_cost ASC, COALESCE(avg_rating, 0) DESC';
        break;
      case 'popular':
        orderClause = 'ORDER BY completed_count DESC, review_count DESC, s.id DESC';
        break;
      case 'rating':
      default:
        orderClause = 'ORDER BY COALESCE(avg_rating, 0) DESC, review_count DESC, s.id DESC';
        break;
    }

    const rows = this.db.prepare(`
      SELECT
        s.*,
        u.name AS owner_name,
        u.location AS owner_location,
        u.timezone AS owner_timezone,
        u.availability AS owner_availability,
        u.avatar_color AS owner_avatar_color,
        (SELECT AVG(r.rating) FROM reviews r WHERE r.skill_id = s.id) AS avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.skill_id = s.id) AS review_count,
        (SELECT COUNT(*) FROM swaps sw WHERE sw.skill_id = s.id AND sw.status = 'completed') AS completed_count
      FROM skills s
      JOIN users u ON u.id = s.user_id
      ${whereClause}
      ${orderClause}
    `).all(...params);

    return rows.map(formatSkillRow);
  }

  getSkillById(skillId) {
    const id = parsePositiveIntId(skillId, 'skill ID');
    const row = this.db.prepare(`
      SELECT
        s.*,
        u.name AS owner_name,
        u.bio AS owner_bio,
        u.location AS owner_location,
        u.timezone AS owner_timezone,
        u.availability AS owner_availability,
        u.avatar_color AS owner_avatar_color,
        (SELECT AVG(r.rating) FROM reviews r WHERE r.skill_id = s.id) AS avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.skill_id = s.id) AS review_count,
        (SELECT COUNT(*) FROM swaps sw WHERE sw.skill_id = s.id AND sw.status = 'completed') AS completed_count
      FROM skills s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ?
    `).get(id);

    if (!row) {
      throw new AppError(404, 'Skill listing not found');
    }

    const reviews = this.db.prepare(`
      SELECT
        r.id, r.rating, r.comment, r.created_at,
        u.id AS reviewer_id, u.name AS reviewer_name, u.avatar_color AS reviewer_avatar_color
      FROM reviews r
      JOIN users u ON u.id = r.reviewer_id
      WHERE r.skill_id = ?
      ORDER BY r.created_at DESC
    `).all(id);

    const ownerWanted = this.db.prepare(`
      SELECT id, title, category, target_level
      FROM wanted_skills
      WHERE user_id = ?
    `).all(row.user_id);

    const skill = formatSkillRow(row);
    skill.owner.bio = row.owner_bio || '';
    skill.owner.wantedSkills = ownerWanted.map((w) => ({
      id: w.id,
      title: w.title,
      category: w.category,
      targetLevel: w.target_level
    }));
    skill.reviews = reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
      reviewer: {
        id: r.reviewer_id,
        name: r.reviewer_name,
        avatarColor: r.reviewer_avatar_color
      }
    }));

    return skill;
  }

  createSkill(userId, payload) {
    const { title, category, level, format, durationMinutes, creditsCost, description, tags } =
      validateSkillPayload(payload);

    const info = this.db.prepare(`
      INSERT INTO skills (user_id, title, category, level, format, duration_minutes, credits_cost, description, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, title, category, level, format, durationMinutes, creditsCost, description, JSON.stringify(tags));

    return this.getSkillById(Number(info.lastInsertRowid));
  }

  updateSkill(userId, skillId, payload) {
    const id = parsePositiveIntId(skillId, 'skill ID');
    const existing = this.db.prepare('SELECT * FROM skills WHERE id = ?').get(id);
    if (!existing) throw new AppError(404, 'Skill listing not found');
    if (existing.user_id !== userId) throw new AppError(403, 'You can only edit your own skill listings');

    const { title, category, level, format, durationMinutes, creditsCost, description, tags, isActive } =
      validateSkillPayload(payload, existing);

    this.db.prepare(`
      UPDATE skills
      SET title = ?, category = ?, level = ?, format = ?, duration_minutes = ?, credits_cost = ?, description = ?, tags = ?, is_active = ?
      WHERE id = ?
    `).run(title, category, level, format, durationMinutes, creditsCost, description, JSON.stringify(tags), isActive, id);

    return this.getSkillById(id);
  }

  deleteSkill(userId, skillId) {
    const id = parsePositiveIntId(skillId, 'skill ID');
    const existing = this.db.prepare('SELECT * FROM skills WHERE id = ?').get(id);
    if (!existing) throw new AppError(404, 'Skill listing not found');
    if (existing.user_id !== userId) throw new AppError(403, 'You can only delete your own skill listings');

    const activeSwaps = this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM swaps
      WHERE (skill_id = ? OR offered_skill_id = ?) AND status IN ('pending', 'accepted')
    `).get(id, id).count;

    if (activeSwaps > 0) {
      throw new AppError(400, 'Cannot remove a skill with pending or accepted swap sessions');
    }

    const totalSwaps = this.db.prepare(`
      SELECT COUNT(*) AS count FROM swaps WHERE skill_id = ? OR offered_skill_id = ?
    `).get(id, id).count;

    if (totalSwaps > 0) {
      this.db.prepare('UPDATE skills SET is_active = 0 WHERE id = ?').run(id);
      return { deleted: true, archived: true };
    }

    this.db.prepare('DELETE FROM skills WHERE id = ?').run(id);
    return { deleted: true, archived: false };
  }

  addWantedSkill(userId, payload) {
    const { title, category, targetLevel, notes } = validateWantedSkillPayload(payload);

    const info = this.db.prepare(`
      INSERT INTO wanted_skills (user_id, title, category, target_level, notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, title, category, targetLevel, notes);

    const row = this.db.prepare('SELECT * FROM wanted_skills WHERE id = ?').get(Number(info.lastInsertRowid));
    return {
      id: row.id,
      userId: row.user_id,
      title: row.title,
      category: row.category,
      targetLevel: row.target_level,
      notes: row.notes,
      createdAt: row.created_at
    };
  }

  deleteWantedSkill(userId, wantedId) {
    const id = parsePositiveIntId(wantedId, 'wanted skill ID');
    const row = this.db.prepare('SELECT * FROM wanted_skills WHERE id = ?').get(id);
    if (!row) throw new AppError(404, 'Wanted skill not found');
    if (row.user_id !== userId) throw new AppError(403, 'You can only remove your own wanted skills');
    this.db.prepare('DELETE FROM wanted_skills WHERE id = ?').run(id);
    return { deleted: true };
  }

  getMatchesForUser(userId) {
    const myOffered = this.listSkills({ userId, includeInactive: false });
    const myWanted = this.db.prepare('SELECT * FROM wanted_skills WHERE user_id = ?').all(userId);
    const otherSkills = this.listSkills({ includeInactive: false }).filter((s) => s.userId !== userId);

    const allOtherWantedRows = this.db.prepare('SELECT * FROM wanted_skills WHERE user_id != ?').all(userId);
    const wantedByUser = new Map();
    for (const w of allOtherWantedRows) {
      if (!wantedByUser.has(w.user_id)) wantedByUser.set(w.user_id, []);
      wantedByUser.get(w.user_id).push(w);
    }

    const matches = [];

    for (const skill of otherSkills) {
      const reasons = [];
      let score = 0;
      let theyTeachWhatIWant = false;
      let iTeachWhatTheyWant = false;
      let matchingOfferedSkill = null;

      const skillTokens = new Set([
        ...tokenize(skill.title),
        ...tokenize(skill.description),
        ...skill.tags.flatMap((t) => tokenize(t))
      ]);

      for (const want of myWanted) {
        const wantTokens = tokenize(want.title);
        const keywordHit = wantTokens.some((t) => skillTokens.has(t));
        const categoryHit = want.category === skill.category;

        if (keywordHit) {
          score += 45;
          theyTeachWhatIWant = true;
          reasons.push(`Teaches "${want.title}" you want to learn`);
          break;
        } else if (categoryHit) {
          score += 22;
          theyTeachWhatIWant = true;
          reasons.push(`Matches your interest in ${want.category}`);
          break;
        }
      }

      const theirWanted = wantedByUser.get(skill.userId) || [];
      for (const theirWant of theirWanted) {
        const theirWantTokens = tokenize(theirWant.title);
        for (const mine of myOffered) {
          const myTokens = new Set([
            ...tokenize(mine.title),
            ...tokenize(mine.description),
            ...mine.tags.flatMap((t) => tokenize(t))
          ]);
          const keywordHit = theirWantTokens.some((t) => myTokens.has(t));
          const categoryHit = theirWant.category === mine.category;

          if (keywordHit) {
            score += 45;
            iTeachWhatTheyWant = true;
            matchingOfferedSkill = { id: mine.id, title: mine.title };
            reasons.push(`${skill.owner.name} wants to learn "${theirWant.title}" — swap your "${mine.title}"!`);
            break;
          } else if (categoryHit && !matchingOfferedSkill) {
            score += 20;
            iTeachWhatTheyWant = true;
            matchingOfferedSkill = { id: mine.id, title: mine.title };
            reasons.push(`${skill.owner.name} seeks ${theirWant.category} skills like your "${mine.title}"`);
          }
        }
        if (iTeachWhatTheyWant && score >= 45) break;
      }

      if (reasons.length === 0) continue;

      if (skill.avgRating) {
        score += Math.round(skill.avgRating * 2);
      }

      const isMutual = theyTeachWhatIWant && iTeachWhatTheyWant;
      if (isMutual) score += 15;

      matches.push({
        skill,
        matchScore: Math.min(100, score),
        isMutual,
        matchingOfferedSkill,
        reasons
      });
    }

    matches.sort((a, b) => {
      if (b.isMutual !== a.isMutual) return Number(b.isMutual) - Number(a.isMutual);
      return b.matchScore - a.matchScore;
    });

    return matches;
  }

  listSwapsForUser(userId, { role = 'all', status = 'all' } = {}) {
    const conditions = [];
    const params = [];

    if (role === 'incoming') {
      conditions.push('sw.provider_id = ?');
      params.push(userId);
    } else if (role === 'outgoing') {
      conditions.push('sw.requester_id = ?');
      params.push(userId);
    } else {
      conditions.push('(sw.requester_id = ? OR sw.provider_id = ?)');
      params.push(userId, userId);
    }

    if (status && status !== 'all') {
      conditions.push('sw.status = ?');
      params.push(status);
    }

    const rows = this.db.prepare(`
      SELECT
        sw.*,
        s.title AS skill_title,
        s.category AS skill_category,
        s.duration_minutes AS skill_duration,
        os.title AS offered_skill_title,
        req.name AS requester_name,
        req.avatar_color AS requester_avatar_color,
        prov.name AS provider_name,
        prov.avatar_color AS provider_avatar_color,
        (SELECT COUNT(*) FROM messages m WHERE m.swap_id = sw.id AND m.sender_id != ? AND m.is_read = 0) AS unread_count,
        (SELECT COUNT(*) FROM messages m WHERE m.swap_id = sw.id) AS message_count,
        (SELECT r.id FROM reviews r WHERE r.swap_id = sw.id) AS review_id,
        (SELECT r.rating FROM reviews r WHERE r.swap_id = sw.id) AS review_rating
      FROM swaps sw
      JOIN skills s ON s.id = sw.skill_id
      LEFT JOIN skills os ON os.id = sw.offered_skill_id
      JOIN users req ON req.id = sw.requester_id
      JOIN users prov ON prov.id = sw.provider_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY
        CASE sw.status
          WHEN 'pending' THEN 1
          WHEN 'accepted' THEN 2
          WHEN 'completed' THEN 3
          ELSE 4
        END,
        sw.updated_at DESC,
        sw.id DESC
    `).all(userId, ...params);

    return rows.map((r) => ({
      id: r.id,
      skillId: r.skill_id,
      skillTitle: r.skill_title,
      skillCategory: r.skill_category,
      skillDuration: r.skill_duration,
      offeredSkillId: r.offered_skill_id,
      offeredSkillTitle: r.offered_skill_title || null,
      creditsAmount: r.credits_amount,
      scheduledFor: r.scheduled_for,
      format: r.format,
      note: r.note,
      status: r.status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      direction: r.provider_id === userId ? 'incoming' : 'outgoing',
      unreadCount: Number(r.unread_count || 0),
      messageCount: Number(r.message_count || 0),
      hasReview: Boolean(r.review_id),
      reviewRating: r.review_rating || null,
      requester: {
        id: r.requester_id,
        name: r.requester_name,
        avatarColor: r.requester_avatar_color
      },
      provider: {
        id: r.provider_id,
        name: r.provider_name,
        avatarColor: r.provider_avatar_color
      }
    }));
  }

  getSwapById(userId, swapId) {
    const id = parsePositiveIntId(swapId, 'swap ID');
    const swaps = this.listSwapsForUser(userId);
    const found = swaps.find((s) => s.id === id);
    if (!found) {
      throw new AppError(404, 'Swap session not found');
    }
    return found;
  }

  createSwap(requesterId, payload) {
    const { skillId, offeredSkillId, scheduledFor, format, note } = validateSwapPayload(payload);

    return withTransaction(this.db, () => {
      const skill = this.db.prepare('SELECT * FROM skills WHERE id = ? AND is_active = 1').get(skillId);
      if (!skill) throw new AppError(404, 'Skill listing not found or inactive');
      if (skill.user_id === requesterId) {
        throw new AppError(400, 'You cannot book your own skill listing');
      }

      let creditsAmount = skill.credits_cost;
      if (offeredSkillId) {
        const offered = this.db.prepare('SELECT * FROM skills WHERE id = ? AND user_id = ? AND is_active = 1').get(offeredSkillId, requesterId);
        if (!offered) {
          throw new AppError(400, 'Selected offered skill must be an active skill you own');
        }
        creditsAmount = 0;
      }

      const requester = this.db.prepare('SELECT * FROM users WHERE id = ?').get(requesterId);
      if (!requester) throw new AppError(404, 'Requester account not found');
      if (requester.credits < creditsAmount) {
        throw new AppError(400, `Insufficient credits. This session requires ${creditsAmount} credits, and you have ${requester.credits}.`);
      }

      const info = this.db.prepare(`
        INSERT INTO swaps (skill_id, requester_id, provider_id, offered_skill_id, credits_amount, scheduled_for, format, note, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(skill.id, requesterId, skill.user_id, offeredSkillId, creditsAmount, scheduledFor, format, note);

      const swapId = Number(info.lastInsertRowid);

      if (creditsAmount > 0) {
        const nextBalance = requester.credits - creditsAmount;
        this.db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(nextBalance, requesterId);
        this.db.prepare(`
          INSERT INTO credit_transactions (user_id, swap_id, amount, balance_after, type, description)
          VALUES (?, ?, ?, ?, 'escrow_hold', ?)
        `).run(requesterId, swapId, -creditsAmount, nextBalance, `Reserved credits for ${skill.title}`);
      }

      if (note) {
        this.db.prepare(`
          INSERT INTO messages (swap_id, sender_id, body, is_read)
          VALUES (?, ?, ?, 0)
        `).run(swapId, requesterId, note);
      }

      return this.getSwapById(requesterId, swapId);
    });
  }

  updateSwapStatus(userId, swapId, nextStatus) {
    const id = parsePositiveIntId(swapId, 'swap ID');
    const allowedStatuses = ['accepted', 'declined', 'cancelled', 'completed'];
    if (!allowedStatuses.includes(nextStatus)) {
      throw new AppError(400, `Invalid status. Allowed: ${allowedStatuses.join(', ')}`);
    }

    return withTransaction(this.db, () => {
      const swap = this.db.prepare(`
        SELECT sw.*, s.title AS skill_title
        FROM swaps sw
        JOIN skills s ON s.id = sw.skill_id
        WHERE sw.id = ?
      `).get(id);

      if (!swap) throw new AppError(404, 'Swap session not found');

      const isProvider = swap.provider_id === userId;
      const isRequester = swap.requester_id === userId;
      if (!isProvider && !isRequester) {
        throw new AppError(403, 'You are not a participant in this swap');
      }

      if (nextStatus === 'accepted') {
        if (swap.status !== 'pending') throw new AppError(400, 'Only pending swaps can be accepted');
        if (!isProvider) throw new AppError(403, 'Only the skill mentor can accept a swap request');
      } else if (nextStatus === 'declined') {
        if (swap.status !== 'pending') throw new AppError(400, 'Only pending swaps can be declined');
        if (!isProvider) throw new AppError(403, 'Only the skill mentor can decline a swap request');
      } else if (nextStatus === 'cancelled') {
        if (!['pending', 'accepted'].includes(swap.status)) {
          throw new AppError(400, 'Only pending or accepted swaps can be cancelled');
        }
        if (swap.status === 'pending' && !isRequester) {
          throw new AppError(403, 'Mentors should decline pending requests rather than cancel');
        }
      } else if (nextStatus === 'completed') {
        if (swap.status !== 'accepted') {
          throw new AppError(400, 'Only accepted swaps can be marked completed');
        }
      }

      this.db.prepare(`
        UPDATE swaps
        SET status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextStatus, swap.id);

      if (swap.credits_amount > 0) {
        if (nextStatus === 'declined' || nextStatus === 'cancelled') {
          const requester = this.db.prepare('SELECT credits FROM users WHERE id = ?').get(swap.requester_id);
          const nextBalance = requester.credits + swap.credits_amount;
          this.db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(nextBalance, swap.requester_id);
          this.db.prepare(`
            INSERT INTO credit_transactions (user_id, swap_id, amount, balance_after, type, description)
            VALUES (?, ?, ?, ?, 'refund', ?)
          `).run(
            swap.requester_id,
            swap.id,
            swap.credits_amount,
            nextBalance,
            `Refunded credits for ${nextStatus} session: ${swap.skill_title}`
          );
        } else if (nextStatus === 'completed') {
          const provider = this.db.prepare('SELECT credits FROM users WHERE id = ?').get(swap.provider_id);
          const nextBalance = provider.credits + swap.credits_amount;
          this.db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(nextBalance, swap.provider_id);
          this.db.prepare(`
            INSERT INTO credit_transactions (user_id, swap_id, amount, balance_after, type, description)
            VALUES (?, ?, ?, ?, 'session_earned', ?)
          `).run(
            swap.provider_id,
            swap.id,
            swap.credits_amount,
            nextBalance,
            `Earned credits teaching ${swap.skill_title}`
          );
        }
      }

      return this.getSwapById(userId, swap.id);
    });
  }

  listMessages(userId, swapId) {
    const id = parsePositiveIntId(swapId, 'swap ID');
    const swap = this.db.prepare('SELECT * FROM swaps WHERE id = ?').get(id);
    if (!swap) throw new AppError(404, 'Swap session not found');
    if (swap.requester_id !== userId && swap.provider_id !== userId) {
      throw new AppError(403, 'Access denied to this conversation');
    }

    this.db.prepare(`
      UPDATE messages
      SET is_read = 1
      WHERE swap_id = ? AND sender_id != ? AND is_read = 0
    `).run(id, userId);

    const rows = this.db.prepare(`
      SELECT
        m.id, m.swap_id, m.sender_id, m.body, m.is_read, m.created_at,
        u.name AS sender_name, u.avatar_color AS sender_avatar_color
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.swap_id = ?
      ORDER BY m.created_at ASC, m.id ASC
    `).all(id);

    return rows.map((r) => ({
      id: r.id,
      swapId: r.swap_id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderAvatarColor: r.sender_avatar_color,
      body: r.body,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at
    }));
  }

  sendMessage(userId, swapId, bodyText) {
    const id = parsePositiveIntId(swapId, 'swap ID');
    const body = String(bodyText || '').trim();
    if (!body || body.length > 2000) {
      throw new AppError(400, 'Message must be between 1 and 2000 characters');
    }

    const swap = this.db.prepare('SELECT * FROM swaps WHERE id = ?').get(id);
    if (!swap) throw new AppError(404, 'Swap session not found');
    if (swap.requester_id !== userId && swap.provider_id !== userId) {
      throw new AppError(403, 'Access denied to this conversation');
    }

    const info = this.db.prepare(`
      INSERT INTO messages (swap_id, sender_id, body, is_read)
      VALUES (?, ?, ?, 0)
    `).run(id, userId, body);

    const row = this.db.prepare(`
      SELECT
        m.id, m.swap_id, m.sender_id, m.body, m.is_read, m.created_at,
        u.name AS sender_name, u.avatar_color AS sender_avatar_color
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.id = ?
    `).get(Number(info.lastInsertRowid));

    return {
      id: row.id,
      swapId: row.swap_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      senderAvatarColor: row.sender_avatar_color,
      body: row.body,
      isRead: Boolean(row.is_read),
      createdAt: row.created_at
    };
  }

  getUnreadCount(userId) {
    const row = this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM messages m
      JOIN swaps sw ON sw.id = m.swap_id
      WHERE (sw.requester_id = ? OR sw.provider_id = ?)
        AND m.sender_id != ?
        AND m.is_read = 0
    `).get(userId, userId, userId);
    return Number(row.count || 0);
  }

  createReview(userId, swapId, payload) {
    const id = parsePositiveIntId(swapId, 'swap ID');
    const { rating, comment } = validateReviewPayload(payload);

    const swap = this.db.prepare('SELECT * FROM swaps WHERE id = ?').get(id);
    if (!swap) throw new AppError(404, 'Swap session not found');
    if (swap.requester_id !== userId) {
      throw new AppError(403, 'Only the learner who booked the session can leave a review');
    }
    if (swap.status !== 'completed') {
      throw new AppError(400, 'You can only review a completed session');
    }

    const existing = this.db.prepare('SELECT id FROM reviews WHERE swap_id = ?').get(swap.id);
    if (existing) {
      throw new AppError(409, 'This session has already been reviewed');
    }

    const info = this.db.prepare(`
      INSERT INTO reviews (swap_id, skill_id, reviewer_id, reviewee_id, rating, comment)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(swap.id, swap.skill_id, userId, swap.provider_id, rating, comment);

    const row = this.db.prepare('SELECT * FROM reviews WHERE id = ?').get(Number(info.lastInsertRowid));
    return {
      id: row.id,
      swapId: row.swap_id,
      skillId: row.skill_id,
      reviewerId: row.reviewer_id,
      revieweeId: row.reviewee_id,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at
    };
  }

  getCreditTransactions(userId) {
    const rows = this.db.prepare(`
      SELECT id, user_id, swap_id, amount, balance_after, type, description, created_at
      FROM credit_transactions
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
    `).all(userId);

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      swapId: r.swap_id,
      amount: r.amount,
      balanceAfter: r.balance_after,
      type: r.type,
      description: r.description,
      createdAt: r.created_at
    }));
  }
}
