import { api } from '../api.js';
import { state } from '../state.js';
import { avatarHtml, closeModal, esc, formatDateTime, icon, openModal, showToast } from '../ui.js';
import { openAuthModal } from './authModal.js';

function txTypeBadge(type) {
  const map = {
    welcome_bonus: ['badge-primary', 'Welcome'],
    escrow_hold: ['badge-warning', 'Escrow'],
    session_earned: ['badge-success', 'Earned'],
    refund: ['badge-accent', 'Refund']
  };
  const [cls, label] = map[type] || ['badge', type];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function openSkillEditorModal(skill, handlers) {
  const isEdit = Boolean(skill);
  const { categories, levels, formats } = state.meta;

  const html = `
    <form id="skill-editor-form">
      <div class="form-group">
        <label for="sk-title">Skill Title</label>
        <input class="input" id="sk-title" name="title" required minlength="3" maxlength="100" value="${esc(skill?.title || '')}" placeholder="e.g. Python APIs with FastAPI & SQLite" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="sk-category">Category</label>
          <select class="select" id="sk-category" name="category">
            ${categories.map((c) => `<option value="${esc(c)}" ${skill?.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="sk-level">Level</label>
          <select class="select" id="sk-level" name="level">
            ${levels.map((l) => `<option value="${esc(l)}" ${skill?.level === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="sk-format">Format</label>
          <select class="select" id="sk-format" name="format">
            ${formats.map((f) => `<option value="${esc(f)}" ${skill?.format === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label for="sk-duration">Duration (minutes)</label>
          <input class="input" id="sk-duration" name="durationMinutes" type="number" min="15" max="240" step="15" value="${skill?.durationMinutes || 60}" required />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="sk-credits">Credit Cost (1–10)</label>
          <input class="input" id="sk-credits" name="creditsCost" type="number" min="1" max="10" value="${skill?.creditsCost || 1}" required />
        </div>
        <div class="form-group">
          <label for="sk-tags">Tags (comma separated)</label>
          <input class="input" id="sk-tags" name="tags" value="${esc(skill?.tags?.join(', ') || '')}" placeholder="React, TypeScript, Hooks" />
        </div>
      </div>
      <div class="form-group">
        <label for="sk-desc">What learners will walk away with</label>
        <textarea class="textarea" id="sk-desc" name="description" rows="3" required minlength="15" maxlength="1200" placeholder="Describe your teaching style, agenda, and prerequisites...">${esc(skill?.description || '')}</textarea>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:0.65rem">
        <button type="button" class="btn btn-secondary" id="cancel-skill-modal">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Publish Skill'}</button>
      </div>
    </form>
  `;

  openModal(isEdit ? 'Edit Skill Listing' : 'Offer a New Skill', html, (root) => {
    root.querySelector('#cancel-skill-modal')?.addEventListener('click', closeModal);
    root.querySelector('#skill-editor-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get('title'),
        category: fd.get('category'),
        level: fd.get('level'),
        format: fd.get('format'),
        durationMinutes: Number(fd.get('durationMinutes')),
        creditsCost: Number(fd.get('creditsCost')),
        tags: fd.get('tags'),
        description: fd.get('description')
      };
      try {
        if (isEdit) {
          await api.updateSkill(skill.id, payload);
          showToast('Skill listing updated.', 'success');
        } else {
          await api.createSkill(payload);
          showToast('New skill published to the marketplace!', 'success');
        }
        closeModal();
        await handlers.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

export async function renderProfileView(container, handlers) {
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        ${icon('coins', 32)}
        <h3>Sign in to manage your Profile &amp; Credit Wallet</h3>
        <p>Publish skills you can teach, list skills you want to learn, and inspect every credit transaction.</p>
        <button class="btn btn-primary" id="profile-signin-btn">Sign In / Try Demo ${icon('arrowRight', 15)}</button>
      </div>
    `;
    container.querySelector('#profile-signin-btn')?.addEventListener('click', () => {
      openAuthModal(() => handlers.refreshAll(), 'login');
    });
    return;
  }

  let transactions = [];
  try {
    const res = await api.getTransactions();
    transactions = res.transactions || [];
  } catch {
    transactions = [];
  }

  const u = state.user;
  const { categories, levels, avatarColors } = state.meta;

  container.innerHTML = `
    <section class="wallet-banner">
      <div class="wallet-banner-user">
        ${avatarHtml(u, 'lg')}
        <div>
          <h2>${esc(u.name)}</h2>
          <div class="wallet-banner-sub">
            ${esc(u.email)} · ${esc(u.location || 'Remote')} · ${esc(u.availability || 'Flexible')}
          </div>
        </div>
      </div>
      <div class="wallet-balance-box">
        <div class="wallet-balance-label">Available Wallet Balance</div>
        <div class="wallet-balance-value">${u.credits} Skill Credit${u.credits === 1 ? '' : 's'}</div>
      </div>
    </section>

    <div class="profile-grid">
      <section class="card">
        <div>
          <h3 style="margin:0;font-size:1.08rem">Mentor Profile Settings</h3>
          <div style="font-size:0.82rem;color:var(--text-soft)">Displayed on your skill cards and public mentor modal.</div>
        </div>

        <form id="profile-edit-form">
          <div class="form-group">
            <label for="prof-name">Display Name</label>
            <input class="input" id="prof-name" name="name" required value="${esc(u.name)}" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label for="prof-location">Location</label>
              <input class="input" id="prof-location" name="location" value="${esc(u.location)}" placeholder="City, Country" />
            </div>
            <div class="form-group">
              <label for="prof-timezone">Timezone</label>
              <input class="input" id="prof-timezone" name="timezone" value="${esc(u.timezone)}" placeholder="America/Los_Angeles" />
            </div>
          </div>
          <div class="form-group">
            <label for="prof-availability">Availability</label>
            <input class="input" id="prof-availability" name="availability" value="${esc(u.availability)}" placeholder="Weekdays after 6pm" />
          </div>
          <div class="form-group">
            <label for="prof-color">Avatar Accent Color</label>
            <select class="select" id="prof-color" name="avatarColor">
              ${avatarColors.map((c) => `<option value="${esc(c)}" ${u.avatarColor === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="prof-bio">Bio</label>
            <textarea class="textarea" id="prof-bio" name="bio" rows="3">${esc(u.bio)}</textarea>
          </div>
          <button type="submit" class="btn btn-primary">${icon('check', 15)} Save Profile</button>
        </form>
      </section>

      <div class="stack">
        <section class="card">
          <div class="card-header" style="align-items:center">
            <div>
              <h3 style="margin:0;font-size:1.08rem">Skills I Teach (${state.offeredSkills.length})</h3>
              <div style="font-size:0.82rem;color:var(--text-soft)">Earn credits or propose direct 1-for-1 swaps.</div>
            </div>
            <button class="btn btn-primary btn-sm" id="add-skill-btn">${icon('plus', 14)} Offer Skill</button>
          </div>

          <div class="stack" style="gap:0.65rem">
            ${
              state.offeredSkills.length
                ? state.offeredSkills
                    .map(
                      (s) => `
                    <div class="list-item-row">
                      <div>
                        <div style="font-weight:700">${esc(s.title)}</div>
                        <div style="font-size:0.8rem;color:var(--text-soft)">
                          ${esc(s.category)} · ${esc(s.level)} · ${esc(s.format)} · ${s.durationMinutes}m · <strong>${s.creditsCost} cr</strong>
                        </div>
                      </div>
                      <div style="display:flex;gap:0.45rem">
                        <button class="btn btn-secondary btn-sm" data-edit-skill="${s.id}">${icon('edit', 13)} Edit</button>
                        <button class="btn btn-danger btn-sm" data-delete-skill="${s.id}">${icon('trash', 13)} Remove</button>
                      </div>
                    </div>
                  `
                    )
                    .join('')
                : '<p style="margin:0;color:var(--text-soft);font-size:0.88rem">You haven\'t listed any skills yet. Click "Offer Skill" to start teaching!</p>'
            }
          </div>
        </section>

        <section class="card">
          <div>
            <h3 style="margin:0;font-size:1.08rem">Skills I Want to Learn (${state.wantedSkills.length})</h3>
            <div style="font-size:0.82rem;color:var(--text-soft)">Used by the Smart Matcher to surface 2-way mutual exchanges.</div>
          </div>

          <div class="badges-row">
            ${
              state.wantedSkills.length
                ? state.wantedSkills
                    .map(
                      (w) => `
                    <span class="badge badge-accent" style="padding:0.38rem 0.72rem">
                      ${esc(w.title)} (${esc(w.category)})
                      <button type="button" data-remove-want="${w.id}" aria-label="Remove ${esc(w.title)}" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:800;margin-left:0.3rem;padding:0">×</button>
                    </span>
                  `
                    )
                    .join('')
                : '<span style="color:var(--text-soft);font-size:0.86rem">No learning goals added yet.</span>'
            }
          </div>

          <form id="add-wanted-form" style="padding-top:0.75rem;border-top:1px solid var(--border)">
            <div class="form-row">
              <input class="input" name="title" required minlength="2" placeholder="Skill you want (e.g. Spanish, Rust, Figma)" />
              <select class="select" name="category">
                ${categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;gap:0.65rem;margin-top:0.65rem;flex-wrap:wrap">
              <select class="select" name="targetLevel" style="width:auto">
                ${levels.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('')}
              </select>
              <button type="submit" class="btn btn-secondary btn-sm">${icon('plus', 13)} Add Learning Goal</button>
            </div>
          </form>
        </section>

        <section class="card">
          <div>
            <h3 style="margin:0;font-size:1.08rem">Credit Ledger (${transactions.length})</h3>
            <div style="font-size:0.82rem;color:var(--text-soft)">Complete atomic audit trail of earned, escrowed, and refunded credits.</div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                ${
                  transactions.length
                    ? transactions
                        .map(
                          (tx) => `
                        <tr>
                          <td style="white-space:nowrap">${formatDateTime(tx.createdAt)}</td>
                          <td>${txTypeBadge(tx.type)}</td>
                          <td>${esc(tx.description)}</td>
                          <td style="font-weight:700;font-variant-numeric:tabular-nums;color:${tx.amount >= 0 ? 'var(--success)' : 'var(--danger)'}">
                            ${tx.amount >= 0 ? `+${tx.amount}` : tx.amount} cr
                          </td>
                          <td style="font-variant-numeric:tabular-nums"><strong>${tx.balanceAfter} cr</strong></td>
                        </tr>
                      `
                        )
                        .join('')
                    : '<tr><td colspan="5" style="color:var(--text-soft)">No credit transactions yet.</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelector('#profile-edit-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api.updateProfile(Object.fromEntries(fd.entries()));
      state.user = res.user;
      showToast('Profile saved!', 'success');
      handlers.renderChrome();
      renderProfileView(container, handlers);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelector('#add-skill-btn')?.addEventListener('click', () => {
    openSkillEditorModal(null, handlers);
  });

  container.querySelectorAll('[data-edit-skill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-edit-skill'));
      const skill = state.offeredSkills.find((s) => s.id === id);
      if (skill) openSkillEditorModal(skill, handlers);
    });
  });

  container.querySelectorAll('[data-delete-skill]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.getAttribute('data-delete-skill'));
      try {
        await api.deleteSkill(id);
        showToast('Skill listing removed.', 'success');
        await handlers.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  container.querySelector('#add-wanted-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api.addWantedSkill(Object.fromEntries(fd.entries()));
      showToast('Learning goal added!', 'success');
      await handlers.refreshAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelectorAll('[data-remove-want]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.getAttribute('data-remove-want'));
      try {
        await api.deleteWantedSkill(id);
        showToast('Learning goal removed.', 'success');
        await handlers.refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
