const savedTheme = localStorage.getItem('skillswap_theme') || 'light';

export const state = {
  theme: savedTheme,
  view: 'explore',
  user: null,
  offeredSkills: [],
  wantedSkills: [],
  unreadCount: 0,
  meta: {
    categories: [],
    levels: ['Beginner', 'Intermediate', 'Advanced'],
    formats: ['Online', 'In-Person', 'Hybrid'],
    avatarColors: ['#4F46E5', '#0D9488', '#E11D48', '#7C3AED', '#D97706', '#059669', '#2563EB', '#DC2626'],
    stats: { members: 0, activeSkills: 0, completedSwaps: 0, creditsExchanged: 0 }
  },
  filters: {
    q: '',
    category: 'All',
    level: 'All',
    format: 'All',
    sort: 'rating'
  },
  skills: [],
  matches: [],
  swaps: [],
  swapFilterRole: 'all',
  swapFilterStatus: 'all',
  selectedSwapId: null
};
