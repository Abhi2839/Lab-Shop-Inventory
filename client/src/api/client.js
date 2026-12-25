const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  constructor(status, message, code = 'API_ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest(path, options = {}) {
  const { body, headers, ...rest } = options;

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const errObj = payload?.error || {};
    throw new ApiError(
      response.status,
      errObj.message || `Request failed with status ${response.status}`,
      errObj.code || 'API_ERROR',
      errObj.details || null
    );
  }

  return payload;
}

function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== false) {
      searchParams.set(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export const itemsApi = {
  list: (params) => apiRequest(`/items${buildQuery(params)}`),
  getById: (id) => apiRequest(`/items/${id}`),
  create: (data) => apiRequest('/items', { method: 'POST', body: data }),
  update: (id, data) => apiRequest(`/items/${id}`, { method: 'PUT', body: data }),
  remove: (id) => apiRequest(`/items/${id}`, { method: 'DELETE' }),
  adjustStock: (id, data) => apiRequest(`/items/${id}/stock`, { method: 'POST', body: data }),
};

export const checkoutsApi = {
  list: (params) => apiRequest(`/checkouts${buildQuery(params)}`),
  create: (data) => apiRequest('/checkouts', { method: 'POST', body: data }),
  returnCheckout: (id, data = {}) =>
    apiRequest(`/checkouts/${id}/return`, { method: 'PATCH', body: data }),
};

export const dashboardApi = {
  get: () => apiRequest('/dashboard'),
};
