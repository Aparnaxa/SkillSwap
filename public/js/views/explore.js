import { api } from '../api.js';
import { state } from '../state.js';
import { avatarHtml, closeModal, esc, formatDateTime, icon, openModal, showToast } from '../ui.js';
import { openAuthModal } from './authModal.js';

export async function openPublicProfileModal(userId, handlers) {
  try {
    const profile = await api.getUserProfile(userId);
    const { user, stats, offeredSkills, wantedSkills, reviews } = profile;

    const html = `
      <div style="display:flex;gap:1.1rem;align-items:center;padding:1rem;background:var(--lavender);border:1px solid var(--lavender-border);border-radius:var(--radius);margin-bottom:1.1rem;flex-wrap:wrap">
        ${avatarHtml(user, 'lg')}
        <div style="flex:1;min-width:200px">
          <h4 style="margin:0;font-size:1.2rem;font-weight:800">${esc(user.name)}</h4>
          <div style="font-size:0.84rem;color:var(--text-muted);margin-top:0.2rem;display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap">
            <span>${icon('mapPin', 13)} ${esc(user.location || 'Remote')}</span>
            <span>·</span>
            <span>${icon('clock', 13)} ${esc(user.availability || 'Flexible')}</span>
          </div>
          <div class="badges-row" style="margin-top:0.55rem">
            <span class="badge badge-primary">${stats.sessionsTaught} taught</span>
            <span class="badge badge-accent">${stats.completedSessions} total swaps</span>
            <span class="badge badge-warning">${stats.avgRating ? `${icon('star', 12)} ${stats.avgRating} (${stats.reviewCount})` : 'New Mentor'}</span>
          </div>
        </div>
      </div>

      ${user.bio ? `<p style="color:var(--text-muted);font-size:0.92rem;margin:0 0 1.15rem">${esc(user.bio)}</p>` : ''}

      <div style="margin-bottom:1.15rem">
        <h4 style="margin:0 0 0.55rem;font-size:0.92rem;font-weight:700">Skills Offered (${offeredSkills.length})</h4>
        <div class="stack" style="gap:0.55rem">
          ${
            offeredSkills.length
              ? offeredSkills
                  .map(
                    (s) => `
                  <div class="list-item-row">
                    <div>
                      <div style="font-weight:700;font-size:0.9rem">${esc(s.title)}</div>
                      <div style="font-size:0.78rem;color:var(--text-soft)">${esc(s.category)} · ${esc(s.level)} · ${s.durationMinutes}m · ${s.creditsCost} cr</div>
                    </div>
                    <button class="btn btn-secondary btn-sm" data-open-skill="${s.id}">View ${icon('arrowRight', 13)}</button>
                  </div>
                `
                  )
                  .join('')
              : '<p style="font-size:0.84rem;color:var(--text-soft);margin:0">No active skills listed yet.</p>'
          }
        </div>
      </div>

      <div style="margin-bottom:1.15rem">
        <h4 style="margin:0 0 0.55rem;font-size:0.92rem;font-weight:700">Wants to Learn (${wantedSkills.length})</h4>
        <div class="badges-row">
          ${
            wantedSkills.length
              ? wantedSkills.map((w) => `<span class="badge badge-accent">${esc(w.title)} (${esc(w.category)})</span>`).join('')
              : '<span style="font-size:0.84rem;color:var(--text-soft)">Not specified</span>'
          }
        </div>
      </div>

      <div>
        <h4 style="margin:0 0 0.55rem;font-size:0.92rem;font-weight:700">Recent Reviews (${reviews.length})</h4>
        ${
          reviews.length
            ? reviews
                .slice(0, 4)
                .map(
                  (r) => `
                <div style="padding:0.75rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:0.5rem">
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem">
                    <strong>${esc(r.reviewer.name)}</strong>
                    <span class="rating-pill">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                  </div>
                  <div style="font-size:0.75rem;color:var(--text-soft)">${esc(r.skillTitle)}</div>
                  ${r.comment ? `<p style="margin:0.35rem 0 0;font-size:0.85rem;color:var(--text-muted)">${esc(r.comment)}</p>` : ''}
                </div>
              `
                )
                .join('')
            : '<p style="font-size:0.84rem;color:var(--text-soft);margin:0">No reviews yet.</p>'
        }
      </div>
    `;

    openModal(`${user.name}'s Mentor Profile`, html, (root) => {
      root.querySelectorAll('[data-open-skill]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openSkillDetailModal(Number(btn.getAttribute('data-open-skill')), handlers);
        });
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export async function openSkillDetailModal(skillId, handlers, preselectedOfferedSkillId = null) {
  try {
    const { skill } = await api.getSkill(skillId);
    const isOwn = state.user && state.user.id === skill.userId;
    const defaultDate = new Date(Date.now() + 48 * 3600 * 1000).toISOString().slice(0, 16);

    const myActiveSkills = (state.offeredSkills || []).filter((s) => s.isActive);
    const barterOptions = myActiveSkills
      .map(
        (s) =>
          `<option value="${s.id}" ${Number(preselectedOfferedSkillId) === s.id ? 'selected' : ''}>Swap my "${esc(s.title)}" (0 credits)</option>`
      )
      .join('');

    const bookingSection = !state.user
      ? `
        <div style="padding:1rem;background:var(--lavender);border:1px solid var(--lavender-border);border-radius:var(--radius);display:flex;justify-content:space-between;align-items:center;gap:0.85rem;flex-wrap:wrap">
          <div>
            <strong style="font-size:0.92rem;display:block">Ready to learn this skill?</strong>
            <span style="font-size:0.84rem;color:var(--text-muted)">Sign in to book for ${skill.creditsCost} credit${skill.creditsCost > 1 ? 's' : ''} or propose a 1-on-1 swap.</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="modal-signin-btn">Sign In / Try Demo</button>
        </div>
      `
      : isOwn
        ? `<div class="badge badge-primary">${icon('shield', 13)} This is your own skill listing. Manage it in Profile &amp; Wallet.</div>`
        : `
          <form id="book-swap-form" style="padding:1.1rem;background:var(--lavender);border-radius:var(--radius);border:1px solid var(--lavender-border)">
            <h4 style="margin:0 0 0.85rem;font-size:1rem;font-weight:700;display:flex;align-items:center;gap:0.4rem">
              ${icon('calendar', 16)} Book or Propose a Skill Swap
            </h4>
            <div class="form-row">
              <div class="form-group">
                <label for="swap-date">Proposed Date &amp; Time</label>
                <input class="input" id="swap-date" name="scheduledFor" type="datetime-local" value="${esc(defaultDate)}" required />
              </div>
              <div class="form-group">
                <label for="swap-format">Session Format</label>
                <select class="select" id="swap-format" name="format">
                  ${
                    skill.format === 'Hybrid'
                      ? '<option value="Online">Online</option><option value="In-Person">In-Person</option><option value="Hybrid" selected>Hybrid</option>'
                      : `<option value="${esc(skill.format)}">${esc(skill.format)}</option>`
                  }
                </select>
              </div>
            </div>
            <div class="form-group">
              <label for="swap-payment-mode">Exchange Method</label>
              <select class="select" id="swap-payment-mode" name="offeredSkillId">
                <option value="">Use ${skill.creditsCost} Skill Credit${skill.creditsCost > 1 ? 's' : ''} (Balance: ${state.user.credits} cr)</option>
                ${barterOptions}
              </select>
            </div>
            <div class="form-group">
              <label for="swap-note">Intro Message to ${esc(skill.owner.name)}</label>
              <textarea class="textarea" id="swap-note" name="note" rows="2" placeholder="Share your current level, goals, or preferred topics..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary">Send Swap Request ${icon('arrowRight', 15)}</button>
          </form>
        `;

    const ownerWantsHtml = skill.owner.wantedSkills?.length
      ? `
        <div style="margin-bottom:1rem">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-soft);margin-bottom:0.4rem">${esc(skill.owner.name)} wants to learn:</div>
          <div class="badges-row">
            ${skill.owner.wantedSkills.map((w) => `<span class="badge badge-accent">${esc(w.title)}</span>`).join('')}
          </div>
        </div>
      `
      : '';

    const reviewsHtml = skill.reviews?.length
      ? `
        <div style="margin-top:1.15rem">
          <h4 style="margin:0 0 0.6rem;font-size:0.95rem;font-weight:700">Learner Reviews (${skill.reviews.length})</h4>
          ${skill.reviews
            .map(
              (r) => `
              <div style="padding:0.75rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-sm);margin-bottom:0.55rem">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.83rem">
                  <strong>${esc(r.reviewer.name)}</strong>
                  <span class="rating-pill">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                </div>
                ${r.comment ? `<p style="margin:0.35rem 0 0;font-size:0.85rem;color:var(--text-muted)">${esc(r.comment)}</p>` : ''}
                <div style="font-size:0.72rem;color:var(--text-soft);margin-top:0.25rem">${formatDateTime(r.createdAt)}</div>
              </div>
            `
            )
            .join('')}
        </div>
      `
      : '';

    const html = `
      <div class="badges-row" style="margin-bottom:0.85rem">
        <span class="badge badge-primary">${esc(skill.category)}</span>
        <span class="badge">${esc(skill.level)}</span>
        <span class="badge">${icon('globe', 12)} ${esc(skill.format)}</span>
        <span class="badge">${icon('clock', 12)} ${skill.durationMinutes} min</span>
        <span class="badge badge-accent">${icon('coins', 12)} ${skill.creditsCost} credit${skill.creditsCost > 1 ? 's' : ''}</span>
        ${skill.avgRating ? `<span class="badge badge-warning">${icon('star', 12)} ${skill.avgRating} (${skill.reviewCount})</span>` : ''}
      </div>

      <p style="margin:0 0 1rem;color:var(--text-muted);font-size:0.95rem">${esc(skill.description)}</p>

      ${
        skill.tags.length
          ? `<div class="badges-row" style="margin-bottom:1.1rem">${skill.tags.map((t) => `<span class="tag-chip">#${esc(t)}</span>`).join('')}</div>`
          : ''
      }

      <div class="list-item-row" style="margin-bottom:1rem">
        <div class="mentor-info">
          ${avatarHtml(skill.owner)}
          <div>
            <button type="button" class="mentor-name" id="modal-mentor-profile-btn">${esc(skill.owner.name)}</button>
            <div class="mentor-meta">${esc(skill.owner.location || 'Remote')} · ${esc(skill.owner.availability)}</div>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="modal-mentor-profile-btn-2">View Profile</button>
      </div>

      ${ownerWantsHtml}
      ${bookingSection}
      ${reviewsHtml}
    `;

    openModal(skill.title, html, (root) => {
      root.querySelector('#modal-signin-btn')?.addEventListener('click', () => {
        openAuthModal(async () => {
          await handlers.refreshSession();
          await openSkillDetailModal(skillId, handlers);
        });
      });

      const openProfile = () => openPublicProfileModal(skill.userId, handlers);
      root.querySelector('#modal-mentor-profile-btn')?.addEventListener('click', openProfile);
      root.querySelector('#modal-mentor-profile-btn-2')?.addEventListener('click', openProfile);

      root.querySelector('#book-swap-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const offeredVal = fd.get('offeredSkillId');
        try {
          const res = await api.createSwap({
            skillId: skill.id,
            offeredSkillId: offeredVal ? Number(offeredVal) : null,
            scheduledFor: fd.get('scheduledFor'),
            format: fd.get('format'),
            note: fd.get('note')
          });
          state.user = res.user;
          closeModal();
          showToast('Swap request sent!', 'success');
          await handlers.refreshAll();
          handlers.navigate('swaps');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export function renderExploreView(container, handlers) {
  const { stats, categories, levels, formats } = state.meta;
  const f = state.filters;

  const activeSearch = document.activeElement?.id === 'filter-q';
  const cursorPos = activeSearch ? document.activeElement.selectionStart : null;

  const categoryPills = ['All', ...categories]
    .map(
      (c) => `<button class="pill-btn ${f.category === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
    )
    .join('');

  const cardsHtml = state.skills.length
    ? state.skills
        .map((skill) => {
          const isMine = state.user && state.user.id === skill.userId;
          return `
            <article class="card skill-card">
              <div class="card-header">
                <div class="badges-row">
                  <span class="badge badge-primary">${esc(skill.category)}</span>
                  <span class="badge">${esc(skill.level)}</span>
                  <span class="badge">${esc(skill.format)}</span>
                </div>
                <span class="badge badge-accent">${icon('coins', 12)} ${skill.creditsCost} cr · ${skill.durationMinutes}m</span>
              </div>

              <div>
                <h3 class="card-title">${esc(skill.title)}</h3>
                <p class="card-desc">${esc(skill.description)}</p>
              </div>

              ${
                skill.tags.length
                  ? `<div class="badges-row">${skill.tags
                      .slice(0, 3)
                      .map((t) => `<span class="tag-chip">#${esc(t)}</span>`)
                      .join('')}</div>`
                  : ''
              }

              <div class="mentor-row">
                <div class="mentor-info">
                  ${avatarHtml(skill.owner)}
                  <div>
                    <button type="button" class="mentor-name" data-profile-id="${skill.userId}">${esc(skill.owner.name)}</button>
                    <div class="mentor-meta">${icon('mapPin', 11)} ${esc(skill.owner.location || 'Remote')}</div>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:0.55rem">
                  ${
                    skill.avgRating
                      ? `<span class="rating-pill" title="${skill.reviewCount} reviews">${icon('star', 13)} ${skill.avgRating}</span>`
                      : `<span class="mentor-meta">New</span>`
                  }
                  <button type="button" class="btn ${isMine ? 'btn-secondary' : 'btn-primary'} btn-sm" data-skill-id="${skill.id}">
                    ${isMine ? 'Details' : 'Book'}
                  </button>
                </div>
              </div>
            </article>
          `;
        })
        .join('')
    : `
      <div class="empty-state" style="grid-column:1 / -1">
        ${icon('search', 28)}
        <h3>No matching skills found</h3>
        <p>Try clearing your search terms or selecting a different category filter.</p>
        <button type="button" class="btn btn-secondary btn-sm" id="reset-filters-btn">Reset All Filters</button>
      </div>
    `;

  container.innerHTML = `
    <section class="hero">
      <div>
        <div class="hero-eyebrow">
          ${icon('sparkles', 14)}
          <span>Peer-to-Peer Time Banking &amp; Mutual Mentorship</span>
        </div>
        <h1>
          Trade skills, <span class="hero-gradient-text">not invoices.</span>
        </h1>
        <p class="hero-lead">
          Teach what you know to earn Skill Credits, or propose a 0-credit direct mutual swap with engineers, designers, musicians, cooks, and language mentors.
        </p>
        <div class="hero-actions">
          ${
            state.user
              ? `<button class="btn btn-primary btn-lg" id="hero-matches-btn">${icon('sparkles', 16)} See Mutual Matches</button>
                 <button class="btn btn-secondary btn-lg" id="hero-offer-btn">${icon('plus', 16)} Offer a Skill</button>`
              : `<button class="btn btn-primary btn-lg" id="hero-join-btn">Get Started — 5 Free Credits ${icon('arrowRight', 16)}</button>
                 <button class="btn btn-secondary btn-lg" id="hero-demo-btn">Try Demo Account</button>`
          }
        </div>
        <div class="hero-steps">
          <div class="hero-step"><span class="hero-step-num">1</span> List a skill you teach</div>
          <div class="hero-step"><span class="hero-step-num">2</span> Earn credits or barter 1-on-1</div>
          <div class="hero-step"><span class="hero-step-num">3</span> Learn &amp; review sessions</div>
        </div>
      </div>

      <div class="hero-visual">
        <div class="exchange-showcase" aria-label="Example mutual skill swap workflow">
          <div class="exchange-showcase-head">
            <span>${icon('repeat', 14)} How Mutual Swaps Work</span>
            <span class="badge badge-success">0 Credits · Direct Barter</span>
          </div>
          <div class="exchange-pair">
            <div class="exchange-node">
              <div class="exchange-node-label">You Teach</div>
              <div class="exchange-node-title">TypeScript &amp; React</div>
              <div class="exchange-node-sub">60 min · Online</div>
            </div>
            <div class="exchange-bridge" aria-hidden="true">${icon('repeat', 16)}</div>
            <div class="exchange-node">
              <div class="exchange-node-label">You Learn</div>
              <div class="exchange-node-title">Conversational Spanish</div>
              <div class="exchange-node-sub">60 min · Online</div>
            </div>
          </div>
        </div>

        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-value">${stats.activeSkills}</div>
            <div class="stat-label">Active Skill Listings</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.members}</div>
            <div class="stat-label">Community Members</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.completedSwaps}</div>
            <div class="stat-label">Completed Swaps</div>
          </div>
          <div class="stat-card">
            <div class="stat-value">${stats.creditsExchanged}</div>
            <div class="stat-label">Credits Exchanged</div>
          </div>
        </div>
      </div>
    </section>

    <section class="filter-bar" aria-label="Search and filter skills">
      <div class="filter-controls">
        <div class="search-input-wrap">
          <span class="search-input-icon">${icon('search', 16)}</span>
          <input class="input" id="filter-q" type="search" placeholder="Search skills, tags, or mentor names..." value="${esc(f.q)}" />
        </div>
        <select class="select" id="filter-level" aria-label="Skill level">
          <option value="All">All Levels</option>
          ${levels.map((l) => `<option value="${esc(l)}" ${f.level === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
        </select>
        <select class="select" id="filter-format" aria-label="Session format">
          <option value="All">All Formats</option>
          ${formats.map((fmt) => `<option value="${esc(fmt)}" ${f.format === fmt ? 'selected' : ''}>${esc(fmt)}</option>`).join('')}
        </select>
        <select class="select" id="filter-sort" aria-label="Sort skills">
          <option value="rating" ${f.sort === 'rating' ? 'selected' : ''}>Sort: Top Rated</option>
          <option value="popular" ${f.sort === 'popular' ? 'selected' : ''}>Sort: Most Sessions</option>
          <option value="credits_asc" ${f.sort === 'credits_asc' ? 'selected' : ''}>Sort: Lowest Credits</option>
          <option value="newest" ${f.sort === 'newest' ? 'selected' : ''}>Sort: Newest</option>
        </select>
      </div>
      <div class="filter-footer">
        <div class="category-pills">${categoryPills}</div>
        <span class="results-count">${state.skills.length} skill${state.skills.length === 1 ? '' : 's'} shown</span>
      </div>
    </section>

    <section class="skills-grid">${cardsHtml}</section>
  `;

  if (activeSearch) {
    const searchInput = container.querySelector('#filter-q');
    if (searchInput) {
      searchInput.focus();
      if (cursorPos !== null) {
        searchInput.setSelectionRange(cursorPos, cursorPos);
      }
    }
  }

  let searchTimer = null;
  container.querySelector('#filter-q')?.addEventListener('input', (e) => {
    state.filters.q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => handlers.loadSkills(), 220);
  });

  container.querySelector('#filter-level')?.addEventListener('change', (e) => {
    state.filters.level = e.target.value;
    handlers.loadSkills();
  });

  container.querySelector('#filter-format')?.addEventListener('change', (e) => {
    state.filters.format = e.target.value;
    handlers.loadSkills();
  });

  container.querySelector('#filter-sort')?.addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    handlers.loadSkills();
  });

  container.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.category = btn.getAttribute('data-cat');
      handlers.loadSkills();
    });
  });

  container.querySelector('#reset-filters-btn')?.addEventListener('click', () => {
    state.filters = { q: '', category: 'All', level: 'All', format: 'All', sort: 'rating' };
    handlers.loadSkills();
  });

  container.querySelectorAll('[data-skill-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openSkillDetailModal(Number(btn.getAttribute('data-skill-id')), handlers);
    });
  });

  container.querySelectorAll('[data-profile-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openPublicProfileModal(Number(btn.getAttribute('data-profile-id')), handlers);
    });
  });

  container.querySelector('#hero-join-btn')?.addEventListener('click', () => {
    openAuthModal(() => handlers.refreshAll(), 'register');
  });

  container.querySelector('#hero-demo-btn')?.addEventListener('click', () => {
    openAuthModal(() => handlers.refreshAll(), 'login');
  });

  container.querySelector('#hero-matches-btn')?.addEventListener('click', () => {
    handlers.navigate('matches');
  });

  container.querySelector('#hero-offer-btn')?.addEventListener('click', () => {
    handlers.navigate('profile');
  });
}
