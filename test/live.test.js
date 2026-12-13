// Live checks against the real TED API (no key). Run: npm run test:live. Skipped unless LIVE=1.
// TED rate-limits bursts, so the calls are few and spaced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchNotices, fetchNotice, buildQuery, tedSearch } from '../src/lib/ted.js';
import { rankNotices, buildBrief } from '../src/lib/score.js';

const LIVE = process.env.LIVE === '1';
async function fetchJson(url, init = {}) {
  const res = await fetch(url, { ...init, headers: { Accept: 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) });
  if (res.status === 404) return null;
  if (!res.ok) { const e = new Error(`TED HTTP ${res.status}`); e.status = res.status; throw e; }
  return res.json();
}
const pause = () => new Promise((r) => setTimeout(r, 2500));

test('live: IT services in Benelux → ranked open notices with future deadlines, then a full brief', { skip: !LIVE, timeout: 120000 }, async () => {
  const profile = { cpv: '72, 48', keywords: 'software', countries: 'BE, NL, LU', minDays: 7 };
  const r = await searchNotices(profile, { fetchJson, limit: 50 });
  console.log(`query: ${r.query}\ntotal: ${r.total}, returned ${r.notices.length}`);
  assert.ok(r.total > 5, 'expected some open IT tenders in Benelux');
  const now = Date.now();
  for (const n of r.notices) {
    assert.ok(['BEL', 'NLD', 'LUX'].includes(n.country), `${n.id} ${n.country}`);
    assert.ok(n.deadline && Date.parse(n.deadline) > now + 6 * 86400000, `${n.id} deadline ${n.deadline}`);
    assert.ok(n.title && n.url.startsWith('https://ted.europa.eu/'));
  }
  const ranked = rankNotices(r.notices, { cpv: ['72000000', '48000000'], keywords: ['software'] });
  console.log(ranked.slice(0, 5).map((n) => `${n.fit.score} ${n.id} ${n.daysLeft}d ${n.title.slice(0, 70)} | ${n.buyer.slice(0, 40)}`).join('\n'));
  await pause();
  const d = await fetchNotice(ranked[0].id, { fetchJson });
  const b = buildBrief(d, { languages: ['ENG', 'FRA', 'NLD'] });
  console.log(b.facts.map(([k, v]) => `${k}: ${String(v).slice(0, 100)}`).join('\n'));
  console.log(b.checks.map((c) => `[${c.status}] ${c.item}: ${c.note.slice(0, 100)}`).join('\n'));
  assert.equal(d.id, ranked[0].id);
  assert.ok(b.checks.length >= 4);
});

test('live: keyword search is case-insensitive and a bad query is reported', { skip: !LIVE, timeout: 120000 }, async () => {
  await pause();
  const now = Date.now();
  const lower = await tedSearch({ query: buildQuery({ keywords: 'cybersecurity', countries: 'BE,FR', minDays: 0 }, now), fields: ['publication-number'], limit: 1, scope: 'ACTIVE' }, { fetchJson });
  await pause();
  const upper = await tedSearch({ query: buildQuery({ keywords: 'cybersecurity', countries: 'BE,FR', minDays: 0 }, now).replace('cybersecurity', 'CYBERSECURITY'), fields: ['publication-number'], limit: 1, scope: 'ACTIVE' }, { fetchJson });
  console.log('cybersecurity BE/FR open:', lower.totalNoticeCount, 'upper:', upper.totalNoticeCount);
  assert.equal(lower.totalNoticeCount, upper.totalNoticeCount);
  await pause();
  await assert.rejects(() => tedSearch({ query: 'classification-cpv IN (', fields: ['publication-number'], limit: 1 }, { fetchJson, retries: 0 }), /TED/);
});
