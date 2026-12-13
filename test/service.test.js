import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeService, shortlistText, PRESETS } from '../src/service.js';
import { normalizeProfile } from '../src/lib/ted.js';
import { NOW, fakeTed, memKvs, fakeJira } from './helpers.js';

const mk = (opts = {}) => {
  const ted = fakeTed(opts); const kvs = memKvs();
  return { ted, kvs, svc: makeService({ fetchJson: ted.fetchJson, kvs, now: () => NOW, sleep: async () => {} }) };
};

test('search is cached for 30 minutes and ranked', async () => {
  const { ted, svc } = mk();
  const a = await svc.search({ cpv: '72', keywords: 'software' });
  const b = await svc.search({ cpv: '72000000', keywords: 'Software' });
  assert.equal(ted.calls.length, 1);
  assert.equal(a.notices.length, 25);
  assert.ok(a.notices[0].fit.score >= a.notices[24].fit.score);
  assert.equal(b.total, 399);
});

test('project search marks notices already in Jira; issues from the page carry the checklist', async () => {
  const { svc } = mk();
  const j = fakeJira();
  const r1 = await svc.searchForProject('BID', { cpv: '72' }, { requestJira: j.requestJira });
  assert.ok(r1.notices.every((n) => n.issueKey === null));
  const out = await svc.createIssues(j.requestJira, 'BID', ['863871-2026', 'ted-861177-2026', 'junk']);
  assert.equal(out.created.length, 2);
  assert.ok(JSON.stringify(j.issues[0].fields.description).includes('taskList'), 'detail notice → checklist');
  const r2 = await svc.searchForProject('BID', { cpv: '72' }, { requestJira: j.requestJira });
  assert.equal(r2.notices.find((n) => n.id === '863871-2026').issueKey, 'BID-1');
  await assert.rejects(() => svc.createIssues(j.requestJira, 'BID', ['nope']), /No valid TED publication numbers/);
});

test('brief uses the saved profile for the fit line; notice details cached', async () => {
  const { ted, svc } = mk();
  await svc.saveProfile('BID', { cpv: '48', keywords: 'Fortinet', countries: 'FR' });
  const { brief } = await svc.brief('863871-2026', { projectKey: 'BID' });
  assert.match(brief.checks.find((c) => c.item === 'Scope fit').note, /Fit \d+\/100/);
  await svc.brief('863871-2026');
  assert.equal(ted.calls.length, 1);
});

test('daily watch: new notices stored, auto-create only for strong fits, nothing twice; unwatched skipped', async () => {
  const { svc, kvs } = mk();
  const j = fakeJira();
  await svc.saveProfile('BID', { cpv: '72000000', keywords: 'software, cloud, Azure' }, { autoCreate: true, minScore: 60 });
  await svc.saveProfile('OFF', { cpv: '72' }, { watch: false });
  const r1 = await svc.watchAll(j.requestJira);
  const bid = r1.find((x) => x.projectKey === 'BID');
  assert.equal(bid.new, 25);
  assert.ok(bid.issues.created.length >= 1 && bid.issues.created.length <= 10, JSON.stringify(bid.issues));
  assert.equal(r1.find((x) => x.projectKey === 'OFF').skipped, 'not watched');
  const results = await kvs.get('results:BID');
  for (const c of bid.issues.created) assert.ok(results.notices.find((n) => n.id === c.id).fit.score >= 60);
  const r2 = await svc.watchAll(j.requestJira);
  assert.equal(r2.find((x) => x.projectKey === 'BID').new, 0);
  assert.equal(j.issues.length, bid.issues.created.length);
});

test('presets are valid profiles; shortlist text', async () => {
  for (const p of Object.values(PRESETS)) normalizeProfile(p);
  const { svc } = mk();
  const r = await svc.search({ cpv: '72' });
  const t = shortlistText(r, { limit: 3 });
  assert.match(t, /^399 open notice\(s\) on TED; best 3 by fit:/);
  assert.equal(t.split('\n').length, 4);
  assert.equal(shortlistText(null), 'No open tenders match.');
});

test('TED rate limit surfaces as a readable error', async () => {
  const { svc } = mk({ fail: [429, 429, 429, 429, 429, 429, 429] });
  await assert.rejects(() => svc.search({ cpv: '72' }), /429|rate limit/);
});
