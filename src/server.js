import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { createDatabase } from './db/connection.js';
import { seedDatabase } from './db/seed.js';
import { logger } from './utils/logger.js';

const db = createDatabase(config.dbPath);
const seedResult = seedDatabase(db);
if (seedResult.seeded) {
  logger.info('Seeded demo database', {
    users: seedResult.users,
    skills: seedResult.skills,
    swaps: seedResult.swaps
  });
}

const { requestHandler } = createApp(db);
const server = http.createServer(requestHandler);

server.listen(config.port, config.host, () => {
  logger.info('SkillSwap server listening', {
    url: `http://${config.host}:${config.port}`,
    env: config.env
  });
});

function shutdown(signal) {
  logger.info('Shutting down SkillSwap server', { signal });
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
