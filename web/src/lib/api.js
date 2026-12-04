const KEY = 'daw.session';

export const session = {
  get: () => JSON.parse(localStorage.getItem(KEY) || 'null'),
  set: (s) => localStorage.setItem(KEY, JSON.stringify(s)),
  clear: () => localStorage.removeItem(KEY),
};

export async function api(path, { method = 'GET', body } = {}) {
  const token = session.get()?.token;
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) session.clear();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
