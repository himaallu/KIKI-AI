// Thin wrapper around the Express API. All paths are relative so the same build
// works behind Vite's dev proxy, in Docker, and on a deployed HTTPS link.

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`${options.method || 'GET'} ${path} failed: ${res.status}`);
  return res.json();
}

export const api = {
  status: () => request('/api/status'),
};
