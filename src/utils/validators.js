import { AppError } from './http.js';

export const CATEGORIES = [
  'Development',
  'Design',
  'Data & AI',
  'Languages',
  'Music & Arts',
  'Career & Business',
  'Lifestyle & Cooking'
];

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const FORMATS = ['Online', 'In-Person', 'Hybrid'];
export const AVATAR_COLORS = [
  '#4F46E5',
  '#0D9488',
  '#E11D48',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#2563EB',
  '#DC2626'
];

export function parsePositiveIntId(raw, label = 'ID') {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return num;
}

export function parseTags(rawTags) {
  if (Array.isArray(rawTags)) {
    return rawTags
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  if (typeof rawTags === 'string') {
    const trimmed = rawTags.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
        }
      } catch {
        // Fall through to comma split
      }
    }
    return trimmed
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  return [];
}

export function validateRegistration(payload = {}) {
  const name = String(payload.name || '').trim();
  const email = String(payload.email || '').trim().toLowerCase();
  const password = String(payload.password || '');
  const bio = String(payload.bio || '').trim().slice(0, 500);
  const location = String(payload.location || '').trim().slice(0, 100);
  const timezone = (String(payload.timezone || 'UTC').trim() || 'UTC').slice(0, 60);
  const availability = (String(payload.availability || 'Flexible').trim() || 'Flexible').slice(0, 120);
  const avatarColor = AVATAR_COLORS.includes(payload.avatarColor)
    ? payload.avatarColor
    : AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

  if (name.length < 2 || name.length > 80) {
    throw new AppError(400, 'Name must be between 2 and 80 characters');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    throw new AppError(400, 'Please enter a valid email address');
  }
  if (password.length < 6 || password.length > 128) {
    throw new AppError(400, 'Password must be between 6 and 128 characters long');
  }

  return { name, email, password, bio, location, timezone, availability, avatarColor };
}

export function validateProfileUpdate(payload = {}, existing) {
  const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
  const bio = payload.bio !== undefined ? String(payload.bio).trim().slice(0, 500) : existing.bio;
  const location = payload.location !== undefined ? String(payload.location).trim().slice(0, 100) : existing.location;
  const timezone = payload.timezone !== undefined ? (String(payload.timezone).trim() || 'UTC').slice(0, 60) : existing.timezone;
  const availability = payload.availability !== undefined ? (String(payload.availability).trim() || 'Flexible').slice(0, 120) : existing.availability;
  const avatarColor = payload.avatarColor !== undefined
    ? (AVATAR_COLORS.includes(payload.avatarColor) ? payload.avatarColor : existing.avatar_color)
    : existing.avatar_color;

  if (name.length < 2 || name.length > 80) {
    throw new AppError(400, 'Name must be between 2 and 80 characters');
  }

  return { name, bio, location, timezone, availability, avatarColor };
}

export function validateSkillPayload(payload = {}, existing = null) {
  const title = payload.title !== undefined ? String(payload.title).trim() : existing?.title ?? '';
  const category = payload.category !== undefined ? String(payload.category).trim() : existing?.category ?? '';
  const level = payload.level !== undefined ? String(payload.level).trim() : existing?.level ?? 'Beginner';
  const format = payload.format !== undefined ? String(payload.format).trim() : existing?.format ?? 'Online';
  const durationMinutes = payload.durationMinutes !== undefined
    ? Number(payload.durationMinutes)
    : existing?.duration_minutes ?? 60;
  const creditsCost = payload.creditsCost !== undefined
    ? Number(payload.creditsCost)
    : existing?.credits_cost ?? 1;
  const description = payload.description !== undefined
    ? String(payload.description).trim()
    : existing?.description ?? '';
  const tags = payload.tags !== undefined
    ? parseTags(payload.tags)
    : existing
      ? parseTags(existing.tags)
      : [];
  const isActive = payload.isActive !== undefined
    ? (payload.isActive ? 1 : 0)
    : existing?.is_active ?? 1;

  if (title.length < 3 || title.length > 100) {
    throw new AppError(400, 'Skill title must be between 3 and 100 characters');
  }
  if (!CATEGORIES.includes(category)) {
    throw new AppError(400, `Category must be one of: ${CATEGORIES.join(', ')}`);
  }
  if (!LEVELS.includes(level)) {
    throw new AppError(400, `Level must be one of: ${LEVELS.join(', ')}`);
  }
  if (!FORMATS.includes(format)) {
    throw new AppError(400, `Format must be one of: ${FORMATS.join(', ')}`);
  }
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 240) {
    throw new AppError(400, 'Duration must be an integer between 15 and 240 minutes');
  }
  if (!Number.isInteger(creditsCost) || creditsCost < 1 || creditsCost > 10) {
    throw new AppError(400, 'Credits cost must be an integer between 1 and 10');
  }
  if (description.length < 15 || description.length > 1200) {
    throw new AppError(400, 'Description must be between 15 and 1200 characters');
  }

  return { title, category, level, format, durationMinutes, creditsCost, description, tags, isActive };
}

export function validateWantedSkillPayload(payload = {}) {
  const title = String(payload.title || '').trim();
  const category = String(payload.category || '').trim();
  const targetLevel = String(payload.targetLevel || 'Beginner').trim();
  const notes = String(payload.notes || '').trim().slice(0, 300);

  if (title.length < 2 || title.length > 80) {
    throw new AppError(400, 'Wanted skill title must be between 2 and 80 characters');
  }
  if (!CATEGORIES.includes(category)) {
    throw new AppError(400, `Category must be one of: ${CATEGORIES.join(', ')}`);
  }
  if (!LEVELS.includes(targetLevel)) {
    throw new AppError(400, `Target level must be one of: ${LEVELS.join(', ')}`);
  }

  return { title, category, targetLevel, notes };
}

export function validateSwapPayload(payload = {}) {
  const skillId = parsePositiveIntId(payload.skillId, 'skill ID');
  const offeredSkillId = payload.offeredSkillId ? parsePositiveIntId(payload.offeredSkillId, 'offered skill ID') : null;
  const scheduledFor = String(payload.scheduledFor || '').trim();
  const format = String(payload.format || 'Online').trim();
  const note = String(payload.note || '').trim().slice(0, 1000);

  if (!scheduledFor || Number.isNaN(Date.parse(scheduledFor))) {
    throw new AppError(400, 'A valid proposed date and time is required');
  }
  if (!FORMATS.includes(format)) {
    throw new AppError(400, `Format must be one of: ${FORMATS.join(', ')}`);
  }

  return { skillId, offeredSkillId, scheduledFor, format, note };
}

export function validateReviewPayload(payload = {}) {
  const rating = Number(payload.rating);
  const comment = String(payload.comment || '').trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, 'Rating must be an integer between 1 and 5');
  }
  if (comment.length > 1000) {
    throw new AppError(400, 'Review comment must be under 1000 characters');
  }

  return { rating, comment };
}
