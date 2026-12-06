async function request(path, options = {}) {
  const config = {
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    },
    ...options
  };

  if (options.body && typeof options.body !== 'string') {
    config.body = JSON.stringify(options.body);
  }

  const res = await fetch(path, config);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return data;
}

export const api = {
  getMeta: () => request('/api/meta'),
  getDemoUsers: () => request('/api/auth/demo-users'),
  getMe: () => request('/api/auth/me'),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload) => request('/api/profile', { method: 'PUT', body: payload }),
  getUserProfile: (id) => request(`/api/users/${id}`),

  listSkills: (params = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    const query = qs.toString();
    return request(`/api/skills${query ? `?${query}` : ''}`);
  },
  getSkill: (id) => request(`/api/skills/${id}`),
  createSkill: (payload) => request('/api/skills', { method: 'POST', body: payload }),
  updateSkill: (id, payload) => request(`/api/skills/${id}`, { method: 'PUT', body: payload }),
  deleteSkill: (id) => request(`/api/skills/${id}`, { method: 'DELETE' }),

  addWantedSkill: (payload) => request('/api/wanted-skills', { method: 'POST', body: payload }),
  deleteWantedSkill: (id) => request(`/api/wanted-skills/${id}`, { method: 'DELETE' }),

  getMatches: () => request('/api/matches'),

  listSwaps: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/swaps${qs ? `?${qs}` : ''}`);
  },
  createSwap: (payload) => request('/api/swaps', { method: 'POST', body: payload }),
  updateSwapStatus: (id, status) => request(`/api/swaps/${id}/status`, { method: 'PATCH', body: { status } }),
  listMessages: (swapId) => request(`/api/swaps/${swapId}/messages`),
  sendMessage: (swapId, body) => request(`/api/swaps/${swapId}/messages`, { method: 'POST', body: { body } }),
  createReview: (swapId, payload) => request(`/api/swaps/${swapId}/reviews`, { method: 'POST', body: payload }),

  getTransactions: () => request('/api/credits/transactions')
};
