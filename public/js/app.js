import { api } from './api.js';
import { state } from './state.js';
import { avatarHtml, esc, icon, showToast } from './ui.js';
import { openAuthModal } from './views/authModal.js';
import { renderExploreView } from './views/explore.js';
import { renderMatchesView } from './views/matches.js';
import { renderProfileView } from './views/profile.js';
import { renderSwapsView } from './views/swaps.js';

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('skillswap_theme', theme);
  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.innerHTML = theme === 'dark' ? icon('sun', 17) : icon('moon', 17);
    btn.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  }
}

function renderChrome() {
  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === state.view);
  });

  const unreadBadge = document.getElementById('nav-unread-badge');
  if (unreadBadge) {
    if (state.user && state.unreadCount > 0) {
      unreadBadge.textContent = String(state.unreadCount);
      unreadBadge.classList.remove('hidden');
    } else {
      unreadBadge.classList.add('hidden');
    }
  }

  const authControls = document.getElementById('auth-controls');
  if (!authControls) return;

  if (state.user) {
    authControls.innerHTML = `
      <div class="user-pill">
        ${avatarHtml(state.user, 'sm')}
        <span class="user-pill-name">${esc(state.user.name.split(' ')[0])}</span>
        <span class="credit-chip" title="Available Skill Credits">${icon('coins', 13)} ${state.user.credits} cr</span>
        <button class="btn btn-secondary btn-sm" id="logout-btn">Sign Out</button>
      </div>
    `;
    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      await api.logout();
      state.user = null;
      state.offeredSkills = [];
      state.wantedSkills = [];
      state.swaps = [];
      state.matches = [];
      state.unreadCount = 0;
      showToast('Signed out.', 'info');
      await handlers.refreshAll();
    });
  } else {
    authControls.innerHTML = `
      <button class="btn btn-secondary btn-sm" id="header-signin-btn">Sign In</button>
      <button class="btn btn-primary btn-sm" id="header-join-btn">Join Free</button>
    `;
    document.getElementById('header-signin-btn')?.addEventListener('click', () => {
      openAuthModal(() => handlers.refreshAll(), 'login');
    });
    document.getElementById('header-join-btn')?.addEventListener('click', () => {
      openAuthModal(() => handlers.refreshAll(), 'register');
    });
  }
}

function renderActiveView() {
  const main = document.getElementById('main-view');
  if (!main) return;

  switch (state.view) {
    case 'matches':
      renderMatchesView(main, handlers);
      break;
    case 'swaps':
      renderSwapsView(main, handlers);
      break;
    case 'profile':
      renderProfileView(main, handlers);
      break;
    case 'explore':
    default:
      renderExploreView(main, handlers);
      break;
  }
}

const handlers = {
  renderChrome,

  navigate(view) {
    state.view = view;
    if (window.location.hash !== `#${view}`) {
      window.location.hash = `#${view}`;
    }
    renderChrome();
    renderActiveView();
  },

  async loadMeta() {
    state.meta = await api.getMeta();
  },

  async loadSkills() {
    const res = await api.listSkills(state.filters);
    state.skills = res.skills || [];
    if (state.view === 'explore') {
      renderActiveView();
    }
  },

  async refreshSession() {
    const me = await api.getMe();
    state.user = me.user || null;
    state.unreadCount = me.unreadCount || 0;
    state.offeredSkills = me.offeredSkills || [];
    state.wantedSkills = me.wantedSkills || [];

    if (state.user) {
      const [swapsRes, matchesRes] = await Promise.all([api.listSwaps(), api.getMatches()]);
      state.swaps = swapsRes.swaps || [];
      state.matches = matchesRes.matches || [];
    } else {
      state.swaps = [];
      state.matches = [];
    }
    renderChrome();
  },

  async refreshUnreadOnly() {
    if (!state.user) return;
    const me = await api.getMe();
    state.unreadCount = me.unreadCount || 0;
    renderChrome();
  },

  async refreshAll() {
    await Promise.all([this.loadMeta(), this.loadSkills(), this.refreshSession()]);
    renderChrome();
    renderActiveView();
  }
};

async function init() {
  applyTheme(state.theme);

  const hashView = window.location.hash.replace('#', '');
  if (['explore', 'matches', 'swaps', 'profile'].includes(hashView)) {
    state.view = hashView;
  }

  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('brand-link')?.addEventListener('click', (e) => {
    e.preventDefault();
    handlers.navigate('explore');
  });

  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.navigate(btn.getAttribute('data-view'));
    });
  });

  window.addEventListener('hashchange', () => {
    const next = window.location.hash.replace('#', '') || 'explore';
    if (['explore', 'matches', 'swaps', 'profile'].includes(next) && next !== state.view) {
      state.view = next;
      renderChrome();
      renderActiveView();
    }
  });

  try {
    await handlers.refreshAll();
  } catch (err) {
    showToast(`Failed to initialize SkillSwap: ${err.message}`, 'error');
  }
}

init();
