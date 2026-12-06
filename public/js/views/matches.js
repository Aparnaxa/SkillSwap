import { state } from '../state.js';
import { avatarHtml, esc, icon } from '../ui.js';
import { openAuthModal } from './authModal.js';
import { openPublicProfileModal, openSkillDetailModal } from './explore.js';

export function renderMatchesView(container, handlers) {
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        ${icon('sparkles', 32)}
        <h3>Sign in to see your personalized skill matches</h3>
        <p>We compare the skills you want to learn with what mentors teach — and highlight 2-way mutual swaps.</p>
        <button class="btn btn-primary" id="matches-signin-btn">Sign In / Try Demo ${icon('arrowRight', 15)}</button>
      </div>
    `;
    container.querySelector('#matches-signin-btn')?.addEventListener('click', () => {
      openAuthModal(() => handlers.refreshAll(), 'login');
    });
    return;
  }

  const matches = state.matches || [];
  const mutualCount = matches.filter((m) => m.isMutual).length;

  container.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Smart Skill Matches for ${esc(state.user.name)}</h2>
        <p>Ranked by mutual learning goals, skill overlap, and verified mentor ratings.</p>
      </div>
      <button class="btn btn-secondary btn-sm" id="edit-wants-btn">${icon('edit', 14)} Update Learning Goals</button>
    </div>

    <div class="kpi-strip">
      <div class="kpi-tile">
        <div class="kpi-tile-value">${mutualCount}</div>
        <div class="kpi-tile-label">2-Way Mutual Swaps</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${matches.length}</div>
        <div class="kpi-tile-label">Total Compatible Mentors</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${state.wantedSkills.length}</div>
        <div class="kpi-tile-label">Active Learning Goals</div>
      </div>
      <div class="kpi-tile">
        <div class="kpi-tile-value">${state.offeredSkills.length}</div>
        <div class="kpi-tile-label">Skills You Offer</div>
      </div>
    </div>

    ${
      matches.length === 0
        ? `
          <div class="empty-state">
            ${icon('sparkles', 32)}
            <h3>No matches found yet</h3>
            <p>Add skills you want to learn and skills you can teach in your Profile so our matcher can surface mutual exchanges.</p>
            <button class="btn btn-primary" id="go-profile-btn">Go to Profile &amp; Wallet ${icon('arrowRight', 15)}</button>
          </div>
        `
        : `
          <div class="skills-grid">
            ${matches
              .map(
                (m) => `
              <article class="card skill-card ${m.isMutual ? 'mutual-card' : ''}">
                <div class="card-header">
                  <div class="badges-row">
                    ${
                      m.isMutual
                        ? `<span class="badge badge-success">${icon('repeat', 12)} Mutual Match · ${m.matchScore}%</span>`
                        : `<span class="badge badge-primary">${icon('sparkles', 12)} Match · ${m.matchScore}%</span>`
                    }
                    <span class="badge">${esc(m.skill.category)}</span>
                  </div>
                  <span class="badge badge-accent">${icon('coins', 12)} ${m.skill.creditsCost} cr</span>
                </div>

                <div>
                  <h3 class="card-title">${esc(m.skill.title)}</h3>
                  <div class="match-meter" aria-label="Compatibility score ${m.matchScore}%">
                    <div class="match-meter-fill" style="width:${m.matchScore}%"></div>
                  </div>
                  <ul class="match-reasons">
                    ${m.reasons
                      .map(
                        (r) => `
                      <li>
                        <span class="match-reasons-icon">${icon('check', 14)}</span>
                        <span>${esc(r)}</span>
                      </li>
                    `
                      )
                      .join('')}
                  </ul>
                </div>

                <div class="mentor-row">
                  <div class="mentor-info">
                    ${avatarHtml(m.skill.owner)}
                    <div>
                      <button type="button" class="mentor-name" data-profile-id="${m.skill.userId}">${esc(m.skill.owner.name)}</button>
                      <div class="mentor-meta">${icon('mapPin', 11)} ${esc(m.skill.owner.location || 'Remote')}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="btn ${m.isMutual ? 'btn-accent' : 'btn-primary'} btn-sm"
                    data-match-skill="${m.skill.id}"
                    data-offered-skill="${m.matchingOfferedSkill ? m.matchingOfferedSkill.id : ''}"
                  >
                    ${m.isMutual ? `${icon('repeat', 13)} Propose Swap` : 'Book Session'}
                  </button>
                </div>
              </article>
            `
              )
              .join('')}
          </div>
        `
    }
  `;

  container.querySelector('#edit-wants-btn')?.addEventListener('click', () => handlers.navigate('profile'));
  container.querySelector('#go-profile-btn')?.addEventListener('click', () => handlers.navigate('profile'));

  container.querySelectorAll('[data-profile-id]').forEach((btn) => {
    btn.addEventListener('click', () => openPublicProfileModal(Number(btn.getAttribute('data-profile-id')), handlers));
  });

  container.querySelectorAll('[data-match-skill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const skillId = Number(btn.getAttribute('data-match-skill'));
      const offered = btn.getAttribute('data-offered-skill');
      openSkillDetailModal(skillId, handlers, offered ? Number(offered) : null);
    });
  });
}
