import { pathToFileURL } from 'node:url';
import { config } from '../config.js';
import { createDatabase, withTransaction } from './connection.js';
import { hashPassword } from '../utils/auth.js';

export const DEMO_PASSWORD = 'password123';

export function seedDatabase(db, { reset = false } = {}) {
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (existingCount > 0 && !reset) {
    return { seeded: false, reason: 'already_populated' };
  }

  const demoPasswordHash = hashPassword(DEMO_PASSWORD);

  return withTransaction(db, () => {
    if (reset) {
      db.exec(`
        DELETE FROM credit_transactions;
        DELETE FROM reviews;
        DELETE FROM messages;
        DELETE FROM swaps;
        DELETE FROM wanted_skills;
        DELETE FROM skills;
        DELETE FROM users;
        DELETE FROM sqlite_sequence;
      `);
    }

    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password_hash, bio, location, timezone, availability, avatar_color, credits)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const users = [
      {
        name: 'Maya Lin',
        email: 'maya@skillswap.demo',
        bio: 'Senior frontend engineer passionate about clean TypeScript, design systems, and learning conversational Spanish before my trip to Madrid.',
        location: 'San Francisco, CA',
        timezone: 'America/Los_Angeles',
        availability: 'Weekdays after 5pm PT, Sat mornings',
        avatarColor: '#4F46E5',
        credits: 7
      },
      {
        name: 'Sofia Morales',
        email: 'sofia@skillswap.demo',
        bio: 'Bilingual product marketer & native Spanish tutor. Building my first side project in React and looking for frontend code reviews.',
        location: 'Austin, TX',
        timezone: 'America/Chicago',
        availability: 'Tue/Thu evenings, Weekends',
        avatarColor: '#0D9488',
        credits: 6
      },
      {
        name: 'Alex Rivera',
        email: 'alex@skillswap.demo',
        bio: 'Staff UX designer & Figma enthusiast. Happy to review portfolios, wireframes, and component libraries in exchange for Python or guitar lessons.',
        location: 'Brooklyn, NY',
        timezone: 'America/New_York',
        availability: 'Mon/Wed evenings, Sundays',
        avatarColor: '#E11D48',
        credits: 5
      },
      {
        name: 'Priya Patel',
        email: 'priya@skillswap.demo',
        bio: 'ML engineer specializing in Python, SQL analytics, and practical LLM evals. Always eager to learn UI design and photography.',
        location: 'Seattle, WA',
        timezone: 'America/Los_Angeles',
        availability: 'Flexible evenings & weekends',
        avatarColor: '#7C3AED',
        credits: 8
      },
      {
        name: 'Marcus Vance',
        email: 'marcus@skillswap.demo',
        bio: 'Acoustic fingerstyle guitarist of 12 years and audio hobbyist. Looking to sharpen cloud architecture and Docker fundamentals.',
        location: 'Chicago, IL',
        timezone: 'America/Chicago',
        availability: 'Evenings after 6pm CT',
        avatarColor: '#D97706',
        credits: 4
      },
      {
        name: 'Elena Rostova',
        email: 'elena@skillswap.demo',
        bio: 'Artisan baker & culinary instructor teaching naturally leavened sourdough and French pastry techniques. Curious about data visualization.',
        location: 'Portland, OR',
        timezone: 'America/Los_Angeles',
        availability: 'Sat & Sun afternoons',
        avatarColor: '#059669',
        credits: 6
      },
      {
        name: 'Noah Kim',
        email: 'noah@skillswap.demo',
        bio: 'Cloud & DevOps architect (AWS, Kubernetes, Terraform). Helping builders ship reliably while learning Mandarin and video storytelling.',
        location: 'Toronto, Canada',
        timezone: 'America/Toronto',
        availability: 'Weeknights 7-9pm ET',
        avatarColor: '#2563EB',
        credits: 5
      },
      {
        name: 'David Okafor',
        email: 'david@skillswap.demo',
        bio: 'Documentary filmmaker and DaVinci Resolve colorist. Offering editing & storytelling workshops; seeking public speaking and Python automation.',
        location: 'London, UK',
        timezone: 'Europe/London',
        availability: 'Weekends & Tue/Wed evenings GMT',
        avatarColor: '#DC2626',
        credits: 5
      }
    ];

    const userIds = {};
    for (const u of users) {
      const info = insertUser.run(
        u.name,
        u.email,
        demoPasswordHash,
        u.bio,
        u.location,
        u.timezone,
        u.availability,
        u.avatarColor,
        u.credits
      );
      userIds[u.email] = Number(info.lastInsertRowid);
    }

    const insertSkill = db.prepare(`
      INSERT INTO skills (user_id, title, category, level, format, duration_minutes, credits_cost, description, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const skillsData = [
      {
        owner: 'maya@skillswap.demo',
        title: 'Modern TypeScript & React Architecture',
        category: 'Development',
        level: 'Intermediate',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Hands-on pair programming covering React hooks, state modeling, strict TypeScript generics, and refactoring real components cleanly.',
        tags: ['TypeScript', 'React', 'Frontend', 'Code Review']
      },
      {
        owner: 'maya@skillswap.demo',
        title: 'Design Systems & Accessible CSS',
        category: 'Design',
        level: 'Beginner',
        format: 'Online',
        duration: 45,
        cost: 1,
        description: 'Build reusable tokens, responsive CSS Grid/Flexbox layouts, keyboard navigation, and WCAG-compliant contrast in an interactive session.',
        tags: ['CSS', 'Accessibility', 'UI', 'Design Tokens']
      },
      {
        owner: 'sofia@skillswap.demo',
        title: 'Conversational Spanish for Travel & Work',
        category: 'Languages',
        level: 'Beginner',
        format: 'Online',
        duration: 60,
        cost: 1,
        description: 'Relaxed, practical Spanish conversation tailored to real-world scenarios: cafes, introductions, tech chats, and pronunciation coaching.',
        tags: ['Spanish', 'Speaking', 'Conversation', 'Travel']
      },
      {
        owner: 'sofia@skillswap.demo',
        title: 'Product Launch Storytelling & Copywriting',
        category: 'Career & Business',
        level: 'Intermediate',
        format: 'Online',
        duration: 45,
        cost: 2,
        description: 'Craft landing page messaging, value propositions, and launch announcements that turn technical features into clear user benefits.',
        tags: ['Marketing', 'Copywriting', 'Positioning', 'SaaS']
      },
      {
        owner: 'alex@skillswap.demo',
        title: 'Figma Prototyping & UI Critique',
        category: 'Design',
        level: 'Intermediate',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Bring your app mockups or portfolio case study for structured critique, auto-layout mastery, and interactive Figma component flows.',
        tags: ['Figma', 'UX Design', 'Prototyping', 'Portfolio']
      },
      {
        owner: 'alex@skillswap.demo',
        title: 'UX User Interviews & Usability Testing',
        category: 'Design',
        level: 'Beginner',
        format: 'Hybrid',
        duration: 60,
        cost: 1,
        description: 'Learn how to write unbiased interview scripts, run 30-minute usability tests, and synthesize findings into actionable product fixes.',
        tags: ['UX Research', 'Usability', 'Product']
      },
      {
        owner: 'priya@skillswap.demo',
        title: 'Python Data Analysis with Pandas & SQL',
        category: 'Data & AI',
        level: 'Beginner',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Go from raw CSVs and SQLite tables to clean metrics, cohort analyses, and reproducible notebooks using Python and SQL.',
        tags: ['Python', 'SQL', 'Pandas', 'Analytics']
      },
      {
        owner: 'priya@skillswap.demo',
        title: 'Practical LLM Prompting & Evaluation Harnesses',
        category: 'Data & AI',
        level: 'Advanced',
        format: 'Online',
        duration: 75,
        cost: 3,
        description: 'Design deterministic eval suites, structured JSON outputs, and retrieval pipelines so your AI features hold up in production.',
        tags: ['LLM', 'AI Engineering', 'Evals', 'Python']
      },
      {
        owner: 'marcus@skillswap.demo',
        title: 'Acoustic Fingerstyle Guitar Foundations',
        category: 'Music & Arts',
        level: 'Beginner',
        format: 'Hybrid',
        duration: 60,
        cost: 1,
        description: 'Master thumb independence, Travis picking patterns, clean chord transitions, and play your first full fingerstyle arrangement.',
        tags: ['Guitar', 'Acoustic', 'Fingerstyle', 'Music']
      },
      {
        owner: 'marcus@skillswap.demo',
        title: 'Home Podcast & Voice Audio Mastering',
        category: 'Music & Arts',
        level: 'Intermediate',
        format: 'Online',
        duration: 45,
        cost: 1,
        description: 'Turn bedroom recordings into crisp studio-quality vocal tracks using EQ, compression, de-essing, and room treatment tricks.',
        tags: ['Audio', 'Podcasting', 'Mixing']
      },
      {
        owner: 'elena@skillswap.demo',
        title: 'Artisan Sourdough Starter to Crusty Boule',
        category: 'Lifestyle & Cooking',
        level: 'Beginner',
        format: 'Hybrid',
        duration: 90,
        cost: 2,
        description: 'Demystify hydration ratios, stretch-and-folds, fermentation timing, and scoring so you bake bakery-grade sourdough at home.',
        tags: ['Sourdough', 'Baking', 'Culinary']
      },
      {
        owner: 'elena@skillswap.demo',
        title: 'French Croissant & Laminated Dough Workshop',
        category: 'Lifestyle & Cooking',
        level: 'Intermediate',
        format: 'In-Person',
        duration: 120,
        cost: 3,
        description: 'Hands-on butter lock-in, turns, temperature control, and proofing for flaky honeycomb croissants in your home kitchen.',
        tags: ['Pastry', 'French Baking', 'Croissants']
      },
      {
        owner: 'noah@skillswap.demo',
        title: 'Docker, CI/CD & Zero-Downtime Deploys',
        category: 'Development',
        level: 'Intermediate',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Containerize your full-stack app, trim image sizes by 80%, and ship automated GitHub Actions deploy pipelines with confidence.',
        tags: ['Docker', 'DevOps', 'CI/CD', 'Cloud']
      },
      {
        owner: 'noah@skillswap.demo',
        title: 'AWS Architecture & Cost Optimization Review',
        category: 'Development',
        level: 'Advanced',
        format: 'Online',
        duration: 60,
        cost: 3,
        description: 'Bring your cloud diagram or bill for a deep dive into VPC networking, IAM least privilege, caching, and cost-cutting wins.',
        tags: ['AWS', 'Architecture', 'Security', 'Cloud']
      },
      {
        owner: 'david@skillswap.demo',
        title: 'Video Storytelling & DaVinci Resolve Editing',
        category: 'Music & Arts',
        level: 'Beginner',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Learn pacing, J-cuts/L-cuts, basic color grading, and narrative structure to turn raw footage into compelling short films.',
        tags: ['Video Editing', 'DaVinci Resolve', 'Storytelling']
      },
      {
        owner: 'david@skillswap.demo',
        title: 'Technical Interview & System Design Mock',
        category: 'Career & Business',
        level: 'Intermediate',
        format: 'Online',
        duration: 60,
        cost: 2,
        description: 'Practice structured problem solving, clear communication under pressure, and real-time feedback on architecture tradeoffs.',
        tags: ['Interviews', 'Career', 'Communication']
      }
    ];

    const skillIds = {};
    for (const s of skillsData) {
      const info = insertSkill.run(
        userIds[s.owner],
        s.title,
        s.category,
        s.level,
        s.format,
        s.duration,
        s.cost,
        s.description,
        JSON.stringify(s.tags)
      );
      skillIds[s.title] = Number(info.lastInsertRowid);
    }

    const insertWanted = db.prepare(`
      INSERT INTO wanted_skills (user_id, title, category, target_level, notes)
      VALUES (?, ?, ?, ?, ?)
    `);

    const wantedData = [
      ['maya@skillswap.demo', 'Conversational Spanish', 'Languages', 'Beginner', 'Preparing for a 3-week trip to Spain'],
      ['maya@skillswap.demo', 'Artisan Sourdough Baking', 'Lifestyle & Cooking', 'Beginner', 'Want to nail my first boule'],
      ['sofia@skillswap.demo', 'React & TypeScript', 'Development', 'Beginner', 'Building a community web app'],
      ['sofia@skillswap.demo', 'Figma UI Design', 'Design', 'Beginner', 'Want to design cleaner landing pages'],
      ['alex@skillswap.demo', 'Python Data Analysis', 'Data & AI', 'Beginner', 'Automating research spreadsheets'],
      ['alex@skillswap.demo', 'Acoustic Guitar', 'Music & Arts', 'Beginner', 'Always wanted to learn fingerstyle'],
      ['priya@skillswap.demo', 'Figma Prototyping', 'Design', 'Intermediate', 'Improving UI intuition for AI tools'],
      ['priya@skillswap.demo', 'Video Editing', 'Music & Arts', 'Beginner', 'Recording crisp ML demo videos'],
      ['marcus@skillswap.demo', 'Docker & Cloud Deployment', 'Development', 'Intermediate', 'Deploying audio web tools'],
      ['elena@skillswap.demo', 'Python & SQL Data Analysis', 'Data & AI', 'Beginner', 'Tracking bakery inventory & margins'],
      ['noah@skillswap.demo', 'Video Storytelling', 'Music & Arts', 'Beginner', 'Creating DevOps tutorials'],
      ['david@skillswap.demo', 'Python Automation', 'Development', 'Beginner', 'Scripting media file organization']
    ];

    for (const [email, title, category, targetLevel, notes] of wantedData) {
      insertWanted.run(userIds[email], title, category, targetLevel, notes);
    }

    const insertSwap = db.prepare(`
      INSERT INTO swaps (skill_id, requester_id, provider_id, offered_skill_id, credits_amount, scheduled_for, format, note, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Swap 1: Completed (Sofia learned TypeScript & React from Maya, paid 2 credits)
    const swap1Id = Number(insertSwap.run(
      skillIds['Modern TypeScript & React Architecture'],
      userIds['sofia@skillswap.demo'],
      userIds['maya@skillswap.demo'],
      null,
      2,
      '2026-11-28T18:00',
      'Online',
      'Would love help untangling state hooks in my side project!',
      'completed',
      '2026-11-24 10:00:00',
      '2026-11-28 19:15:00'
    ).lastInsertRowid);

    // Swap 2: Completed (Alex learned Python Data Analysis from Priya, paid 2 credits)
    const swap2Id = Number(insertSwap.run(
      skillIds['Python Data Analysis with Pandas & SQL'],
      userIds['alex@skillswap.demo'],
      userIds['priya@skillswap.demo'],
      null,
      2,
      '2026-11-30T17:30',
      'Online',
      'Excited to learn Pandas grouping for UX survey exports.',
      'completed',
      '2026-11-25 14:20:00',
      '2026-11-30 18:45:00'
    ).lastInsertRowid);

    // Swap 3: Completed (Marcus learned Docker from Noah, paid 2 credits) -> Wait let's keep credit math exact!
    // Let's check balances:
    // Every user starts with 5 welcome_bonus.
    // Maya: +5 welcome +2 (swap1 earned) = 7. (Matches Maya=7!)
    // Sofia: +5 welcome -2 (swap1 paid) +3? Wait Sofia has 6 in users array -> let's also have Sofia teach Elena or Maya!
    // Let's make Swap 3: Completed (Elena learned Copywriting? Or Maya learned Spanish from Sofia? Let's check!)
    // Better: let's compute user balances directly from transactions so they are guaranteed 100% consistent!
    const swap3Id = Number(insertSwap.run(
      skillIds['Conversational Spanish for Travel & Work'],
      userIds['maya@skillswap.demo'],
      userIds['sofia@skillswap.demo'],
      null,
      1,
      '2026-12-01T19:00',
      'Online',
      'Practicing ordering food and asking for directions before Madrid!',
      'completed',
      '2026-11-29 09:00:00',
      '2026-12-01 20:05:00'
    ).lastInsertRowid);

    // Swap 4: Accepted (Priya booked Figma Prototyping with Alex, 2 credits in escrow)
    const swap4Id = Number(insertSwap.run(
      skillIds['Figma Prototyping & UI Critique'],
      userIds['priya@skillswap.demo'],
      userIds['alex@skillswap.demo'],
      null,
      2,
      '2026-12-10T18:00',
      'Online',
      'Bringing our ML evaluation dashboard prototype for layout feedback.',
      'accepted',
      '2026-12-04 16:00:00',
      '2026-12-05 11:00:00'
    ).lastInsertRowid);

    // Swap 5: Pending incoming to Maya (Noah wants Design Systems & Accessible CSS, 1 credit in escrow)
    const swap5Id = Number(insertSwap.run(
      skillIds['Design Systems & Accessible CSS'],
      userIds['noah@skillswap.demo'],
      userIds['maya@skillswap.demo'],
      null,
      1,
      '2026-12-12T17:00',
      'Online',
      'Want to make our internal DevOps portal keyboard accessible.',
      'pending',
      '2026-12-06 09:30:00',
      '2026-12-06 09:30:00'
    ).lastInsertRowid);

    // Swap 6: Pending mutual barter (Maya proposes Sourdough session to Elena offering React/CSS)
    const swap6Id = Number(insertSwap.run(
      skillIds['Artisan Sourdough Starter to Crusty Boule'],
      userIds['maya@skillswap.demo'],
      userIds['elena@skillswap.demo'],
      skillIds['Design Systems & Accessible CSS'],
      0,
      '2026-12-14T15:00',
      'Online',
      'Happy to swap a CSS layout session for your sourdough starter walkthrough!',
      'pending',
      '2026-12-06 14:10:00',
      '2026-12-06 14:10:00'
    ).lastInsertRowid);

    // Swap 7: Accepted (Marcus booked Docker CI/CD with Noah, 2 credits in escrow)
    const swap7Id = Number(insertSwap.run(
      skillIds['Docker, CI/CD & Zero-Downtime Deploys'],
      userIds['marcus@skillswap.demo'],
      userIds['noah@skillswap.demo'],
      null,
      2,
      '2026-12-11T19:30',
      'Online',
      'Looking forward to containerizing my audio analyzer tool.',
      'accepted',
      '2026-12-05 18:00:00',
      '2026-12-06 08:20:00'
    ).lastInsertRowid);

    // Swap 8: Completed (David learned Acoustic Guitar from Marcus, 1 credit)
    const swap8Id = Number(insertSwap.run(
      skillIds['Acoustic Fingerstyle Guitar Foundations'],
      userIds['david@skillswap.demo'],
      userIds['marcus@skillswap.demo'],
      null,
      1,
      '2026-12-02T18:30',
      'Online',
      'Want to learn fingerpicking basics for composing background film tracks.',
      'completed',
      '2026-11-28 12:00:00',
      '2026-12-02 19:40:00'
    ).lastInsertRowid);

    // Messages
    const insertMessage = db.prepare(`
      INSERT INTO messages (swap_id, sender_id, body, is_read, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    insertMessage.run(swap1Id, userIds['sofia@skillswap.demo'], 'Hi Maya! Sharing my GitHub repo before our session so we can jump straight into the React hooks.', 1, '2026-11-25 11:00:00');
    insertMessage.run(swap1Id, userIds['maya@skillswap.demo'], 'Awesome, just cloned it! See you Thursday at 6pm PT — I have a few clean refactoring ideas ready.', 1, '2026-11-25 14:20:00');

    insertMessage.run(swap4Id, userIds['priya@skillswap.demo'], 'Hey Alex, I added edit access to our Figma draft. Excited to tighten up the table hierarchy!', 1, '2026-12-05 11:15:00');
    insertMessage.run(swap4Id, userIds['alex@skillswap.demo'], 'Got it! Looks super promising already. Let us focus on card density and color contrast first.', 0, '2026-12-06 10:05:00');

    insertMessage.run(swap5Id, userIds['noah@skillswap.demo'], 'Hi Maya, let me know if Dec 12 works on your calendar — happy to adjust by an hour.', 0, '2026-12-06 09:32:00');
    insertMessage.run(swap6Id, userIds['maya@skillswap.demo'], 'Hi Elena! Would love to trade a CSS/Design Systems session for your sourdough starter walkthrough.', 0, '2026-12-06 14:11:00');

    // Reviews on completed swaps
    const insertReview = db.prepare(`
      INSERT INTO reviews (swap_id, skill_id, reviewer_id, reviewee_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertReview.run(
      swap1Id,
      skillIds['Modern TypeScript & React Architecture'],
      userIds['sofia@skillswap.demo'],
      userIds['maya@skillswap.demo'],
      5,
      'Maya explained TypeScript discriminated unions and custom hooks with total clarity. Saved me days of debugging!',
      '2026-11-28 20:00:00'
    );

    insertReview.run(
      swap2Id,
      skillIds['Python Data Analysis with Pandas & SQL'],
      userIds['alex@skillswap.demo'],
      userIds['priya@skillswap.demo'],
      5,
      'Super practical session — we built a reusable Pandas pipeline for my UX survey CSVs in under an hour.',
      '2026-11-30 19:15:00'
    );

    insertReview.run(
      swap3Id,
      skillIds['Conversational Spanish for Travel & Work'],
      userIds['maya@skillswap.demo'],
      userIds['sofia@skillswap.demo'],
      5,
      'Sofia made speaking Spanish feel completely natural and low-pressure. Loved the real-world cafe roleplay!',
      '2026-12-01 20:30:00'
    );

    insertReview.run(
      swap8Id,
      skillIds['Acoustic Fingerstyle Guitar Foundations'],
      userIds['david@skillswap.demo'],
      userIds['marcus@skillswap.demo'],
      4,
      'Great breakdown of thumb independence and alternating bass patterns. Left with a clear 15-minute daily drill.',
      '2026-12-02 20:10:00'
    );

    // Build exact credit ledger & reconcile user balances
    const ledger = {};
    for (const email of Object.keys(userIds)) {
      ledger[email] = 0;
    }

    const insertTx = db.prepare(`
      INSERT INTO credit_transactions (user_id, swap_id, amount, balance_after, type, description, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    function recordTx(email, swapId, amount, type, description, createdAt) {
      ledger[email] += amount;
      insertTx.run(userIds[email], swapId, amount, ledger[email], type, description, createdAt);
    }

    for (const u of users) {
      recordTx(u.email, null, 5, 'welcome_bonus', 'Welcome bonus credits for joining SkillSwap', '2026-11-20 09:00:00');
    }

    // Swap 1: Sofia (-2) -> Maya (+2)
    recordTx('sofia@skillswap.demo', swap1Id, -2, 'escrow_hold', 'Reserved credits for Modern TypeScript & React Architecture', '2026-11-24 10:00:00');
    recordTx('maya@skillswap.demo', swap1Id, 2, 'session_earned', 'Earned credits teaching Modern TypeScript & React Architecture', '2026-11-28 19:15:00');

    // Swap 2: Alex (-2) -> Priya (+2)
    recordTx('alex@skillswap.demo', swap2Id, -2, 'escrow_hold', 'Reserved credits for Python Data Analysis with Pandas & SQL', '2026-11-25 14:20:00');
    recordTx('priya@skillswap.demo', swap2Id, 2, 'session_earned', 'Earned credits teaching Python Data Analysis with Pandas & SQL', '2026-11-30 18:45:00');

    // Swap 3: Maya (-1) -> Sofia (+1)
    recordTx('maya@skillswap.demo', swap3Id, -1, 'escrow_hold', 'Reserved credits for Conversational Spanish for Travel & Work', '2026-11-29 09:00:00');
    recordTx('sofia@skillswap.demo', swap3Id, 1, 'session_earned', 'Earned credits teaching Conversational Spanish for Travel & Work', '2026-12-01 20:05:00');

    // Swap 8: David (-1) -> Marcus (+1)
    recordTx('david@skillswap.demo', swap8Id, -1, 'escrow_hold', 'Reserved credits for Acoustic Fingerstyle Guitar Foundations', '2026-11-28 12:00:00');
    recordTx('marcus@skillswap.demo', swap8Id, 1, 'session_earned', 'Earned credits teaching Acoustic Fingerstyle Guitar Foundations', '2026-12-02 19:40:00');

    // Swap 4: Priya (-2) in escrow for Alex
    recordTx('priya@skillswap.demo', swap4Id, -2, 'escrow_hold', 'Reserved credits for Figma Prototyping & UI Critique', '2026-12-04 16:00:00');

    // Swap 5: Noah (-1) in escrow for Maya
    recordTx('noah@skillswap.demo', swap5Id, -1, 'escrow_hold', 'Reserved credits for Design Systems & Accessible CSS', '2026-12-06 09:30:00');

    // Swap 7: Marcus (-2) in escrow for Noah
    recordTx('marcus@skillswap.demo', swap7Id, -2, 'escrow_hold', 'Reserved credits for Docker, CI/CD & Zero-Downtime Deploys', '2026-12-05 18:00:00');

    // Sync exact reconciled credit balances onto users table
    const updateUserCredits = db.prepare('UPDATE users SET credits = ? WHERE id = ?');
    for (const [email, balance] of Object.entries(ledger)) {
      updateUserCredits.run(balance, userIds[email]);
    }

    return {
      seeded: true,
      users: users.length,
      skills: skillsData.length,
      swaps: 8
    };
  });
}

// Allow running directly via `node src/db/seed.js [--reset]`
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reset = process.argv.includes('--reset');
  const db = createDatabase(config.dbPath);
  const result = seedDatabase(db, { reset });
  console.log('SkillSwap seed result:', result);
  db.close();
}
