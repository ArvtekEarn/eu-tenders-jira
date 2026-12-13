// Jira side: one issue per tender, due date = submission deadline, never twice for the same notice.
// requestJira(path, init) -> Response-like { ok, status, json() }, injected (Forge: asUser()/asApp().requestJira).
import { formatMoney } from './ted.js';
import { PROCEDURES, durationText } from './score.js';

export const LABEL = 'eu-tenders';
export const noticeLabel = (id) => `ted-${id}`;

const text = (t) => ({ type: 'text', text: String(t) });
const strong = (t) => ({ type: 'text', text: String(t), marks: [{ type: 'strong' }] });
const para = (...c) => ({ type: 'paragraph', content: c });
const link = (t, href) => ({ type: 'text', text: String(t), marks: [{ type: 'link', attrs: { href } }] });
const bullets = (items) => ({ type: 'bulletList', content: items.map((c) => ({ type: 'listItem', content: [para(...c)] })) });
const isUrl = (u) => /^https?:\/\/\S+$/.test(u || '');

export function issueSummary(n) {
  const buyer = (n.buyer || '').slice(0, 60);
  return `Tender: ${n.title.slice(0, 150)}${buyer ? ` (${buyer}${n.country ? ', ' + n.country : ''})` : ''}`.replace(/\s+/g, ' ').slice(0, 250);
}

// Local calendar date of the deadline in the buyer's zone is what TED prints; the UTC date can be a day earlier
// for a midnight deadline, so we keep the date TED gave when we have it.
export const dueDate = (n) => (n.deadlineDate || (n.deadline ? n.deadline.slice(0, 10) : null));

export function issueDescription(n, { brief = null, source = '' } = {}) {
  const facts = [
    [strong('Buyer: '), text([n.buyer, n.city, n.countryName].filter(Boolean).join(', ') || 'not stated')],
    [strong('Tender deadline: '), text(n.deadline ? n.deadline.slice(0, 16).replace('T', ' ') + ' UTC' : 'not stated')],
    [strong('Subject: '), text(`${n.cpvLabel || ''}${n.cpv && n.cpv.length ? ' (CPV ' + n.cpv.slice(0, 5).join(', ') + ')' : ''}`.trim() || 'not stated')],
    [strong('Procedure: '), text(PROCEDURES[n.procedure] || n.procedure || 'not stated')],
    [strong('Estimated value: '), text(n.value ? formatMoney(n.value) : 'not published')],
  ];
  if (n.duration) facts.push([strong('Duration: '), text(durationText(n.duration))]);
  if (n.lots > 1) facts.push([strong('Lots: '), text(n.lots)]);
  if (n.fit) facts.push([strong('Fit: '), text(`${n.fit.score}/100 (${n.fit.band}): ${n.fit.reasons.join('; ')}`)]);
  const content = [
    para(text('Public tender found by EU Tenders on TED (Tenders Electronic Daily): '), link(`notice ${n.id}`, n.url)),
    bullets(facts),
  ];
  if (n.description) content.push(para(strong('Description: '), text(n.description.slice(0, 1500))));
  const links = [];
  if (isUrl(n.documentsUrl)) links.push([link('Tender documents', n.documentsUrl)]);
  if (isUrl(n.submissionUrl)) links.push([link('Submission portal', n.submissionUrl)]);
  if (links.length) content.push(bullets(links));
  if (brief && brief.checks && brief.checks.length) {
    content.push(para(strong(`Go/no-go checklist (first read: ${brief.verdict})`)));
    content.push({ type: 'taskList', attrs: { localId: `et-${n.id}` }, content: brief.checks.map((c, i) => ({
      type: 'taskItem', attrs: { localId: `et-${n.id}-${i}`, state: c.status === 'ok' ? 'DONE' : 'TODO' },
      content: [text(`${c.status === 'flag' ? '⚠ ' : ''}${c.item}: ${c.note}`.slice(0, 600))],
    })) });
  }
  content.push(para(text('Data: TED Search API (publications office of the EU). Read the tender documents before deciding; this is not legal advice.' + (source ? ' Source: ' + source + '.' : ''))));
  return { type: 'doc', version: 1, content };
}

export function jqlEscape(s) { return String(s).replace(/["\\]/g, ''); }
async function json(res) { try { return await res.json(); } catch { return null; } }
const H = { Accept: 'application/json', 'Content-Type': 'application/json' };

export async function pickIssueType(requestJira, projectKey) {
  const res = await requestJira(`/rest/api/3/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Cannot read issue types of project ${projectKey} (HTTP ${res.status}).`);
  const body = await json(res);
  const types = (body && (body.issueTypes || body.values)) || [];
  const usable = types.filter((t) => !t.subtask);
  const pref = usable.find((t) => /^task$/i.test(t.name)) || usable.find((t) => /^(story|bug)$/i.test(t.name)) || usable[0];
  if (!pref) throw new Error(`Project ${projectKey} has no issue type that can be created.`);
  return pref.id;
}

// Notices already tracked in this project (any status: a closed "no-go" stays decided). Map noticeId -> issue key.
export async function trackedNotices(requestJira, projectKey) {
  const jql = `project = "${jqlEscape(projectKey)}" AND labels = "${LABEL}" ORDER BY created DESC`;
  const res = await requestJira('/rest/api/3/search/jql', { method: 'POST', headers: H, body: JSON.stringify({ jql, fields: ['labels', 'status'], maxResults: 500 }) });
  const map = new Map();
  if (!res.ok) return map;
  const body = await json(res);
  for (const is of (body && body.issues) || []) {
    for (const l of (is.fields && is.fields.labels) || []) if (l.startsWith('ted-')) map.set(l.slice(4), is.key);
  }
  return map;
}

export const validProjectKey = (k) => /^[A-Z][A-Z0-9_]{0,19}$/.test(k || '');

export async function createTenderIssues(requestJira, projectKey, notices, { briefs = {}, source = '', max = 25 } = {}) {
  if (!validProjectKey(projectKey)) throw new Error('Invalid project key: ' + projectKey);
  if (!notices.length) return { created: [], skipped: [] };
  const typeId = await pickIssueType(requestJira, projectKey);
  const tracked = await trackedNotices(requestJira, projectKey);
  const created = []; const skipped = [];
  for (const n of notices.slice(0, max)) {
    if (tracked.has(n.id)) { skipped.push({ id: n.id, key: tracked.get(n.id) }); continue; }
    const fields = {
      project: { key: projectKey }, issuetype: { id: typeId }, summary: issueSummary(n),
      labels: [LABEL, noticeLabel(n.id)], description: issueDescription(n, { brief: briefs[n.id], source }),
    };
    const due = dueDate(n);
    if (due) fields.duedate = due;
    let res = await requestJira('/rest/api/3/issue', { method: 'POST', headers: H, body: JSON.stringify({ fields }) });
    let body = await json(res);
    // Some projects hide "Due date" from the create screen: retry without it and keep the date in the summary.
    if (!res.ok && body && body.errors && body.errors.duedate) {
      delete fields.duedate;
      fields.summary = `${issueSummary(n)}`.slice(0, 230) + (due ? ` · due ${due}` : '');
      res = await requestJira('/rest/api/3/issue', { method: 'POST', headers: H, body: JSON.stringify({ fields }) });
      body = await json(res);
    }
    if (!res.ok) { skipped.push({ id: n.id, error: `HTTP ${res.status}` + (body && body.errors ? ' ' + JSON.stringify(body.errors).slice(0, 200) : '') }); continue; }
    created.push({ id: n.id, key: body.key, due: fields.duedate || null });
    tracked.set(n.id, body.key);
  }
  if (notices.length > max) skipped.push(...notices.slice(max).map((n) => ({ id: n.id, error: `over the ${max}-issue limit per run` })));
  return { created, skipped };
}
