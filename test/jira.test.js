import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNotice, normalizeDetail } from '../src/lib/ted.js';
import { buildBrief } from '../src/lib/score.js';
import { createTenderIssues, issueSummary, issueDescription, trackedNotices } from '../src/lib/jira.js';
import { NOW, rawById, fakeJira } from './helpers.js';

const N = (id) => normalizeNotice(rawById(id), NOW);

test('creates one issue per notice with due date, labels and ADF description; no duplicates on the second run', async () => {
  const j = fakeJira();
  const out = await createTenderIssues(j.requestJira, 'BID', [N('863871-2026'), N('861177-2026')]);
  assert.deepEqual(out.created.map((c) => [c.key, c.due]), [['BID-1', '2027-01-12'], ['BID-2', '2026-12-28']]);
  const f = j.issues[0].fields;
  assert.deepEqual(f.labels, ['eu-tenders', 'ted-863871-2026']);
  assert.equal(f.duedate, '2027-01-12');
  assert.equal(f.issuetype.id, '10001');
  assert.match(f.summary, /^Tender: Maintenance des solutions Fortinet/);
  assert.match(j.calls.find((c) => c.path === '/rest/api/3/search/jql').body.jql, /project = "BID" AND labels = "eu-tenders"/);
  const again = await createTenderIssues(j.requestJira, 'BID', [N('863871-2026')]);
  assert.deepEqual(again, { created: [], skipped: [{ id: '863871-2026', key: 'BID-1' }] });
});

test('falls back when the project hides the Due date field', async () => {
  const j = fakeJira({ rejectDue: true });
  const out = await createTenderIssues(j.requestJira, 'BID', [N('863871-2026')]);
  assert.equal(out.created.length, 1);
  assert.equal(out.created[0].due, null);
  assert.equal(j.issues[0].fields.duedate, undefined);
  assert.match(j.issues[0].fields.summary, /· due 2027-01-12$/);
});

test('reports per-notice errors, rejects bad keys, uses Story when there is no Task type', async () => {
  const j = fakeJira({ types: [{ id: '7', name: 'Story', subtask: false }, { id: '8', name: 'Sub-task', subtask: true }], failSummary: 'Fortinet' });
  const out = await createTenderIssues(j.requestJira, 'BID', [N('863871-2026'), N('861177-2026')]);
  assert.equal(out.created.length, 1);
  assert.match(out.skipped[0].error, /HTTP 400/);
  assert.equal(j.issues[0].fields.issuetype.id, '7');
  await assert.rejects(() => createTenderIssues(j.requestJira, 'bid" OR 1=1', [N('863871-2026')]), /Invalid project key/);
});

test('description carries facts, links and the checklist as a Jira task list', () => {
  const d = normalizeDetail(rawById('863871-2026'), NOW);
  const doc = issueDescription(d, { brief: buildBrief(d, { now: NOW }) });
  const s = JSON.stringify(doc);
  assert.equal(doc.type, 'doc');
  assert.ok(s.includes('"type":"taskList"'));
  assert.ok(s.includes('Tender documents'));
  assert.ok(s.includes('https://ted.europa.eu/en/notice/-/detail/863871-2026'));
  assert.ok(s.includes('not legal advice'));
  // every text node is non-empty (Jira rejects empty text nodes)
  const walk = (n) => { if (n.type === 'text') assert.ok(n.text.length > 0); (n.content || []).forEach(walk); };
  walk(doc);
});

test('summary length capped at 250 and tracked map read from labels', async () => {
  const long = { ...N('863871-2026'), title: 'x'.repeat(400) };
  assert.ok(issueSummary(long).length <= 250);
  const j = fakeJira();
  await createTenderIssues(j.requestJira, 'BID', [N('861812-2026')]);
  const m = await trackedNotices(j.requestJira, 'BID');
  assert.equal(m.get('861812-2026'), 'BID-1');
});
