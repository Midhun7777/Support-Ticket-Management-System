const TOKEN_KEY = 'sts_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function resolveApiBase() {
  let raw = (import.meta.env.VITE_API_URL || '').replace(/[\r\n\s]+/g, '').trim();
  raw = raw.replace(/\/+$/, '');

  // Detect broken / truncated / missing URL:
  const isBroken = !raw || raw.endsWith('-') || raw === 'https://' || raw === 'http://' || raw === '/api';
  if (isBroken) {
    if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return '/api';
    }
    return 'https://support-ticket-api-vzke.onrender.com/api';
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    if (!raw.endsWith('/api')) {
      raw = `${raw}/api`;
    }
  }
  return raw || '/api';
}

const BASE = resolveApiBase();

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const message = json?.error?.message || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.code = json?.error?.code;
    err.details = json?.error?.details;
    // Map zod-style `details: [{field,message}]` to `fields: {field: message}`.
    err.fields = {};
    if (Array.isArray(json?.error?.details)) {
      for (const d of json.error.details) {
        if (d && d.field) err.fields[d.field] = d.message;
      }
    }
    throw err;
  }
  return json;
}

export const api = {
  register: (data) => request('/auth/register', { method: 'POST', body: data, auth: false }),
  login: (data) => request('/auth/login', { method: 'POST', body: data, auth: false }),
  me: () => request('/auth/me'),

  listTickets: (query = {}) => {
    const qs = new URLSearchParams(query).toString();
    return request(`/tickets${qs ? `?${qs}` : ''}`);
  },
  getTicket: (id) => request(`/tickets/${id}`),
  createTicket: (data) => request('/tickets', { method: 'POST', body: data }),
  updateTicket: (id, data) => request(`/tickets/${id}`, { method: 'PATCH', body: data }),
  deleteTicket: (id) => request(`/tickets/${id}`, { method: 'DELETE' }),
  listComments: (id) => request(`/tickets/${id}/comments`),
  addComment: (id, body) => request(`/tickets/${id}/comments`, { method: 'POST', body: { body } }),

  // admin
  adminListTickets: (query = {}) => {
    const qs = new URLSearchParams(query).toString();
    return request(`/admin/tickets${qs ? `?${qs}` : ''}`);
  },
  adminUpdateTicket: (id, data) => request(`/admin/tickets/${id}`, { method: 'PATCH', body: data }),
  adminStats: () => request('/admin/stats'),
  adminActivity: (query = {}) => {
    const qs = new URLSearchParams(query).toString();
    return request(`/admin/activity${qs ? `?${qs}` : ''}`);
  },

  // notifications
  notifications: (query = {}) => {
    const qs = new URLSearchParams(query).toString();
    return request(`/notifications${qs ? `?${qs}` : ''}`);
  },
  unreadCount: () => request('/notifications/unread-count'),
  markRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request('/notifications/read-all', { method: 'POST' }),
};
