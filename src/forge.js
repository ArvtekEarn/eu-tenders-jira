// Forge adapters: network, storage and Jira access for the pure logic in src/lib.
import { asUser, asApp, fetch, assumeTrustedRoute } from '@forge/api';
import { kvs } from '@forge/kvs';

export async function fetchJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Accept: 'application/json', ...(init.headers || {}) } });
  if (res.status === 404) return null;
  if (!res.ok) {
    let detail = '';
    try { const b = await res.json(); detail = b && b.message ? ': ' + String(b.message).slice(0, 200) : ''; } catch { /* not JSON (nginx 429 page) */ }
    const e = new Error(`TED HTTP ${res.status}${detail}`); e.status = res.status; throw e;
  }
  return res.json();
}

const wrap = (requester) => (path, init) => requester.requestJira(assumeTrustedRoute(path), init);
export const asUserJira = () => wrap(asUser());
export const asAppJira = () => wrap(asApp());
export { kvs };
