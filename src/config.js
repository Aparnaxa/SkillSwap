import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Lightweight zero-dependency .env loader.
 * Existing process.env values take precedence over .env entries.
 */
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(path.join(ROOT_DIR, '.env'));

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';
const DEFAULT_DEV_SECRET = 'skillswap-dev-secret-change-in-production';
const sessionSecret = process.env.SKILLSWAP_SECRET || DEFAULT_DEV_SECRET;

if (isProduction && sessionSecret === DEFAULT_DEV_SECRET) {
  throw new Error('SKILLSWAP_SECRET must be explicitly configured when NODE_ENV=production');
}

const isTestRunner = env === 'test' || process.execArgv.includes('--test') || process.argv.some((a) => a.endsWith('.test.js'));

export const config = {
  rootDir: ROOT_DIR,
  publicDir: path.join(ROOT_DIR, 'public'),
  env,
  isProduction,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1',
  dbPath: process.env.SKILLSWAP_DB_PATH || path.join(ROOT_DIR, 'data', 'skillswap.db'),
  sessionSecret,
  sessionTtlSeconds: Number(process.env.SESSION_TTL_SECONDS || 60 * 60 * 24 * 7),
  welcomeCredits: Number(process.env.WELCOME_CREDITS || 5),
  logLevel: process.env.LOG_LEVEL || (isTestRunner ? 'silent' : 'info'),
  authRateLimitWindowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 40)
};
