import { readFileSync } from 'node:fs';
export const NOW = Date.parse('2026-12-11T12:00:00Z');
export const SEARCH = JSON.parse(readFileSync(new URL('./fixtures/search.json', import.meta.url)));
export const DETAIL = JSON.parse(readFileSync(new URL('./fixtures/detail.json', import.meta.url)));
export const rawById = (id) => [...DETAIL.notices, ...SEARCH.notices].find((n) => n['publication-number'] === id);

// Fake TED: answers publication-number queries from the detail fixture, other queries with the search fixture.
export function fakeTed({ fail = [] } = {}) {
  const calls = [];
  const fetchJson = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const f = fail.shift();
    if (f) throw Object.assign(new Error('TED HTTP ' + f), { status: f });
    const m = /^publication-number=(\S+)$/.exec(body.query);
    if (m) return { notices: DETAIL.notices.filter((n) => n['publication-number'] === m[1]), totalNoticeCount: 1 };
    return { ...SEARCH, notices: SEARCH.notices.slice(0, body.limit) };
  };
  return { fetchJson, calls };
}

export function memKvs() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
    async set(k, v) { m.set(k, structuredClone(v)); },
    query() {
      let prefix = ''; let lim = 20; let cur = 0;
      const q = {
        where(_f, { values }) { prefix = values[0]; return q; },
        limit(n) { lim = n; return q; },
        cursor(c) { cur = Number(c); return q; },
        async getMany() {
          const all = [...m.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value }));
          const results = all.slice(cur, cur + lim);
          return { results, nextCursor: cur + lim < all.length ? String(cur + lim) : undefined };
        },
      };
      return q;
    },
  };
}

// Fake Jira: issue types, JQL search over created issues, create with optional due-date rejection.
export function fakeJira({ rejectDue = false, types = [{ id: '10001', name: 'Task', subtask: false }], failSummary = null } = {}) {
  const issues = []; const calls = [];
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const requestJira = async (path, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, body });
    if (path.includes('/issuetypes')) return res(200, { issueTypes: types });
    if (path === '/rest/api/3/search/jql') return res(200, { issues: issues.map((i) => ({ key: i.key, fields: { labels: i.fields.labels } })) });
    if (path === '/rest/api/3/issue') {
      if (rejectDue && body.fields.duedate) return res(400, { errors: { duedate: "Field 'duedate' cannot be set." } });
      if (failSummary && body.fields.summary.includes(failSummary)) return res(400, { errors: { summary: 'bad' } });
      const key = `BID-${issues.length + 1}`;
      issues.push({ key, fields: body.fields });
      return res(201, { key });
    }
    return res(404, {});
  };
  return { requestJira, issues, calls };
}
