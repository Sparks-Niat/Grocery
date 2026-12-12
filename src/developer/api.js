// Independent API Client for Sparks Digital Developer Console
// Strictly isolated from Client Admin Console storage & tokens

const DEV_TOKEN_KEY = 'sparks_dev_token';
const DEV_USER_KEY = 'sparks_dev_user';
export const DEV_AUTH_EVENT = 'sparks_dev_auth_changed';

const DEFAULT_PROD_API = 'https://grocery-k0jb.onrender.com';

const API_BASE_URL =
  (import.meta.env.VITE_API_URL || '').trim() ||
  (typeof window !== 'undefined' &&
  window.location.hostname &&
  !window.location.hostname.includes('localhost') &&
  !window.location.hostname.includes('127.0.0.1')
    ? DEFAULT_PROD_API
    : '');

export function buildDeveloperApiUrl(endpoint) {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : '/' + endpoint;
  if (API_BASE_URL) {
    const cleanBase = API_BASE_URL.replace(/\/+$/, '');
    if (cleanBase.endsWith('/api')) {
      return cleanBase + cleanEndpoint;
    }
    return cleanBase + '/api' + cleanEndpoint;
  }
  return '/api' + cleanEndpoint;
}

export const devAuthStorage = {
  getToken: () => localStorage.getItem(DEV_TOKEN_KEY),
  setToken: (token) => localStorage.setItem(DEV_TOKEN_KEY, token),
  removeToken: () => {
    localStorage.removeItem(DEV_TOKEN_KEY);
    localStorage.removeItem(DEV_USER_KEY);
  },
  getUser: () => {
    try {
      const raw = localStorage.getItem(DEV_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setUser: (user) => localStorage.setItem(DEV_USER_KEY, JSON.stringify(user))
};

async function devRequest(endpoint, options = {}) {
  const token = devAuthStorage.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-dev-token'] = token;
  }

  const res = await fetch(buildDeveloperApiUrl(endpoint), {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 || res.status === 403) {
    if (token && endpoint !== '/developer/auth/login') {
      devAuthStorage.removeToken();
      window.dispatchEvent(new Event(DEV_AUTH_EVENT));
    }
    throw new Error(data.error || 'Developer authentication required or access forbidden.');
  }

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error(data.error || 'Too many failed login attempts. Please try again shortly.');
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(data.error || 'Backend service is waking up. Please retry in a few seconds.');
    }
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }

  return data;
}

export const devApi = {
  login: async (email, password) => {
    const data = await devRequest('/developer/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.token) {
      devAuthStorage.setToken(data.token);
      devAuthStorage.setUser(data.developer);
      window.dispatchEvent(new Event(DEV_AUTH_EVENT));
    }
    return data;
  },

  logout: async () => {
    try {
      if (devAuthStorage.getToken()) {
        await devRequest('/developer/auth/logout', { method: 'POST' });
      }
    } catch {
      // Clear local session regardless of network failure
    } finally {
      devAuthStorage.removeToken();
      window.dispatchEvent(new Event(DEV_AUTH_EVENT));
    }
  },

  me: () => devRequest('/developer/auth/me'),

  changePassword: async (currentPassword, newPassword) => {
    const data = await devRequest('/developer/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    if (data.token) {
      devAuthStorage.setToken(data.token);
      window.dispatchEvent(new Event(DEV_AUTH_EVENT));
    }
    return data;
  },

  getDashboard: () => devRequest('/developer/dashboard'),

  getWebsiteSettings: () => devRequest('/developer/website-settings'),

  updateWebsiteSettings: (settings) =>
    devRequest('/developer/website-settings', {
      method: 'PUT',
      body: JSON.stringify(settings)
    }),

  updateWebsiteStatus: (isSuspended) =>
    devRequest('/developer/website-status', {
      method: 'PUT',
      body: JSON.stringify({
        isSuspended: Boolean(isSuspended),
        websiteStatus: isSuspended ? 'suspended' : 'active'
      })
    }),

  getLogs: () => devRequest('/developer/logs')
};

export async function fetchPublicSiteStatus(timeoutMs = 3500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(buildDeveloperApiUrl('/site-status'), {
      signal: controller.signal,
      cache: 'no-store'
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}
