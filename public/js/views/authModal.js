import { api } from '../api.js';
import { avatarHtml, closeModal, esc, icon, openModal, showToast } from '../ui.js';

export async function openAuthModal(onSuccess, initialMode = 'login') {
  let mode = initialMode;
  let demoUsers = [];
  try {
    const res = await api.getDemoUsers();
    demoUsers = res.users || [];
  } catch {
    demoUsers = [];
  }

  function render() {
    const demoSection = demoUsers.length
      ? `
        <div style="margin-top:1.35rem;padding-top:1.1rem;border-top:1px solid var(--border)">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.7rem;flex-wrap:wrap">
            <span style="font-size:0.84rem;font-weight:700;color:var(--text-muted)">
              ${icon('sparkles', 14)} Quick 1-Click Demo Login (Development)
            </span>
            <span class="tag-chip">password: <code>password123</code></span>
          </div>
          <div class="demo-grid">
            ${demoUsers
              .map(
                (u) => `
              <button type="button" class="demo-user-btn" data-demo-email="${esc(u.email)}">
                ${avatarHtml(u)}
                <div>
                  <div style="font-weight:700;font-size:0.86rem">${esc(u.name)}</div>
                  <div style="font-size:0.74rem;color:var(--text-soft)">${esc(u.credits)} cr · ${esc(u.offeredCount)} skills</div>
                </div>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    const formHtml =
      mode === 'login'
        ? `
          <form id="auth-form">
            <div class="form-group">
              <label for="auth-email">Email</label>
              <input class="input" id="auth-email" name="email" type="email" required placeholder="maya@skillswap.demo" />
            </div>
            <div class="form-group">
              <label for="auth-password">Password</label>
              <input class="input" id="auth-password" name="password" type="password" required placeholder="••••••••" />
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap">
              <button type="submit" class="btn btn-primary">Sign In ${icon('arrowRight', 15)}</button>
              <button type="button" class="btn btn-secondary btn-sm" id="switch-auth-mode">New here? Create account</button>
            </div>
          </form>
          ${demoSection}
        `
        : `
          <form id="auth-form">
            <div class="form-row">
              <div class="form-group">
                <label for="reg-name">Full Name</label>
                <input class="input" id="reg-name" name="name" required minlength="2" placeholder="Jordan Lee" />
              </div>
              <div class="form-group">
                <label for="reg-email">Email</label>
                <input class="input" id="reg-email" name="email" type="email" required placeholder="jordan@example.com" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label for="reg-password">Password (min 6 chars)</label>
                <input class="input" id="reg-password" name="password" type="password" required minlength="6" />
              </div>
              <div class="form-group">
                <label for="reg-location">Location</label>
                <input class="input" id="reg-location" name="location" placeholder="San Francisco, CA" />
              </div>
            </div>
            <div class="form-group">
              <label for="reg-bio">Short Bio</label>
              <textarea class="textarea" id="reg-bio" name="bio" rows="2" placeholder="What do you love teaching or learning?"></textarea>
            </div>
            <div class="badge badge-accent" style="margin-bottom:1rem;padding:0.4rem 0.75rem">
              ${icon('coins', 14)} You'll receive 5 free welcome credits upon signing up!
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap">
              <button type="submit" class="btn btn-primary">Create Account ${icon('arrowRight', 15)}</button>
              <button type="button" class="btn btn-secondary btn-sm" id="switch-auth-mode">Already have an account? Sign In</button>
            </div>
          </form>
        `;

    openModal(mode === 'login' ? 'Sign In to SkillSwap' : 'Join SkillSwap', formHtml, (root) => {
      root.querySelector('#switch-auth-mode')?.addEventListener('click', () => {
        mode = mode === 'login' ? 'register' : 'login';
        render();
      });

      root.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const payload = Object.fromEntries(fd.entries());
        try {
          if (mode === 'login') {
            await api.login(payload);
            showToast('Welcome back to SkillSwap!', 'success');
          } else {
            await api.register(payload);
            showToast('Account created! 5 welcome credits added.', 'success');
          }
          closeModal();
          await onSuccess();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      root.querySelectorAll('[data-demo-email]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const email = btn.getAttribute('data-demo-email');
          try {
            await api.login({ email, password: 'password123' });
            showToast(`Signed in as ${email.split('@')[0]}!`, 'success');
            closeModal();
            await onSuccess();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    });
  }

  render();
}
