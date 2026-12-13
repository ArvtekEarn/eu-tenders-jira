// Runs the app's real engine (src/service.js, src/lib/*) against the LIVE TED Search API and records what the
// Jira page, the Jira issues and the Rovo actions would show. Jira itself is replaced by an in-memory stand-in
// (test/helpers.js fakeJira) that records the exact REST payloads the app sends. Output: data.js for app.html.
import { writeFileSync } from 'node:fs';
import { makeService, shortlistText, PRESETS } from '../../src/service.js';
import { briefText } from '../../src/lib/score.js';
import { memKvs, fakeJira } from '../../test/helpers.js';

const fetchJson = async (url, init = {}) => {
  const r = await fetch(url, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error('TED HTTP ' + r.status), { status: r.status });
  return r.json();
};
const kvs = memKvs();
const jira = fakeJira();
const svc = makeService({ fetchJson, kvs });
const P = 'BID';
const preset = PRESETS['cyber-be-fr'];
const search = await svc.searchForProject(P, preset, { requestJira: jira.requestJira });
const top = search.notices[0];
const brief = await svc.brief(top.id, { projectKey: P });
const pick2 = search.notices.slice(1, 3).map((n) => n.id);
const c1 = await svc.createIssues(jira.requestJira, P, [top.id]);
const c2 = await svc.createIssues(jira.requestJira, P, pick2);
const again = await svc.createIssues(jira.requestJira, P, [top.id]);
const saved = await svc.saveProfile(P, preset, { watch: true, autoCreate: true });
// Rovo actions: same functions the action handlers call (src/index.js), real output text.
const it = await svc.search({ cpv: '72, 48', countries: 'BE, LU', minDays: 10 });
const agent = {
  searchQuery: 'Find open IT tenders in Belgium and Luxembourg',
  searchInput: { cpv: '72, 48', countries: 'BE, LU', minDays: 10 },
  searchOut: shortlistText(it, { limit: 5 }),
  briefQuery: `Brief me on notice ${top.id} and draft a go/no-go`,
  briefOut: briefText(brief.brief),
};
const issues = jira.issues.map((i) => ({ key: i.key, fields: i.fields }));
const data = { preset, search: { ...search, notices: search.notices.slice(0, 20) }, brief: brief.brief, c1, c2, again, saved, issues, agent };
writeFileSync(new URL('./data.js', import.meta.url), 'window.ET = ' + JSON.stringify(data, null, 1) + ';\n');
console.log('total', search.total, 'shown', search.notices.length, 'query', search.query);
for (const n of search.notices.slice(0, 8)) console.log(n.fit.score, n.id, n.daysLeft + 'd', n.title.slice(0, 70), '|', (n.buyer || '').slice(0, 40), n.country);
console.log('brief', top.id, 'flags', brief.brief.flags, brief.brief.verdict);
console.log('created', JSON.stringify(c1), JSON.stringify(c2), 'again', JSON.stringify(again));
console.log('IT BE/LU total', it.total);
console.log(agent.briefOut);
