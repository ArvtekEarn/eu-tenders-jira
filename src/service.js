// Shared operations used by the Jira page, the Rovo actions and the daily watch.
import { normalizeProfile, searchNotices, fetchNotice, Budget, isNoticeId } from './lib/ted.js';
import { rankNotices, buildBrief, briefText } from './lib/score.js';
import { createTenderIssues, trackedNotices, validProjectKey } from './lib/jira.js';

// Inside Forge's limits: 25 s per UI call, 55 s per Rovo action, 900 s per scheduled run.
// TED rate-limits bursts (HTTP 429 after ~15 quick calls), so each call makes few requests and retries with backoff.
export const BUDGETS = {
  ui: { ms: 20000, maxCalls: 6 },
  action: { ms: 45000, maxCalls: 8 },
  scheduled: { ms: 840000, maxCalls: 120 },
};
const SEARCH_TTL = 30 * 60000;
const NOTICE_TTL = 12 * 3600000;

export const PRESETS = {
  'it-benelux': { label: 'IT services · Benelux', cpv: '72000000, 48000000', keywords: '', countries: 'BE, NL, LU', minDays: 10 },
  'cyber-be-fr': { label: 'Cybersecurity · BE/FR/LU', cpv: '', keywords: "cybersecurity, cyber security, cybersécurité, cyberbeveiliging, information security, sécurité de l'information, informatiebeveiliging, penetration test, test d'intrusion", countries: 'BE, FR, LU', minDays: 10 },
  'translation-eu': { label: 'Translation · EU institutions & BE', cpv: '79530000, 79540000', keywords: 'translation', countries: 'BE, LU', minDays: 7 },
};

function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

export function makeService({ fetchJson, kvs, now = () => Date.now(), clock = Date.now, sleep }) {
  const budgetFor = (kind) => new Budget({ ...BUDGETS[kind], clock });

  async function search(profileInput, { budget = budgetFor('ui'), fresh = false } = {}) {
    const profile = normalizeProfile(profileInput);
    const key = `search:${hash(JSON.stringify(profile))}`;
    const hit = !fresh && (await kvs.get(key));
    let res;
    if (hit && now() - hit.at < SEARCH_TTL) res = hit.res;
    else {
      res = await searchNotices(profile, { fetchJson, now: now(), budget, sleep });
      await kvs.set(key, { at: now(), res });
    }
    const ranked = rankNotices(res.notices, profile);
    return { profile, query: res.query, total: res.total, searchedAt: new Date(now()).toISOString(), notices: ranked };
  }

  async function notice(id, { budget = budgetFor('ui') } = {}) {
    const pid = String(id || '').trim().replace(/^ted-/i, '');
    if (!isNoticeId(pid)) throw new Error(`"${id}" is not a TED publication number (e.g. 863871-2026).`);
    const key = `notice:${pid}`;
    const hit = await kvs.get(key);
    if (hit && now() - hit.at < NOTICE_TTL) return hit.d;
    const d = await fetchNotice(pid, { fetchJson, now: now(), budget, sleep });
    await kvs.set(key, { at: now(), d });
    return d;
  }

  async function brief(id, { projectKey = null, budget } = {}) {
    const d = await notice(id, { budget });
    const profile = projectKey ? (await kvs.get(`profile:${projectKey}`)) : null;
    return { notice: d, brief: buildBrief(d, { now: now(), profile: profile && profile.cpv ? profile : null }) };
  }

  async function saveProfile(projectKey, input, { watch = true, autoCreate = false, minScore = 60 } = {}) {
    if (!validProjectKey(projectKey)) throw new Error('Invalid project key: ' + projectKey);
    const profile = normalizeProfile(input);
    const saved = { ...profile, watch: !!watch, autoCreate: !!autoCreate, minScore: Math.max(0, Math.min(100, Number(minScore) || 60)), savedAt: new Date(now()).toISOString() };
    await kvs.set(`profile:${projectKey}`, saved);
    return saved;
  }
  const getProfile = (projectKey) => kvs.get(`profile:${projectKey}`);
  const lastResults = (projectKey) => kvs.get(`results:${projectKey}`);

  async function searchForProject(projectKey, input, { requestJira = null, budget } = {}) {
    const r = await search(input, { budget });
    await kvs.set(`results:${projectKey}`, { ...r, notices: r.notices.slice(0, 50) });
    const tracked = requestJira ? await trackedNotices(requestJira, projectKey) : new Map();
    return { ...r, notices: r.notices.map((n) => ({ ...n, issueKey: tracked.get(n.id) || null })) };
  }

  // Create issues for the given notice ids. Each issue carries the go/no-go checklist (one detail request per
  // notice, within the budget; when the budget runs out the issue is still created, without the checklist).
  async function createIssues(requestJira, projectKey, ids, { budget = budgetFor('action'), source = 'EU Tenders' } = {}) {
    const wanted = [...new Set((ids || []).map((x) => String(x).trim().replace(/^ted-/i, '')).filter(isNoticeId))];
    if (!wanted.length) throw new Error('No valid TED publication numbers given.');
    const results = (await lastResults(projectKey)) || { notices: [] };
    const byId = new Map(results.notices.map((n) => [n.id, n]));
    const profile = await getProfile(projectKey);
    const tracked = await trackedNotices(requestJira, projectKey);
    const notices = []; const briefs = {};
    for (const id of wanted.slice(0, 25)) {
      if (tracked.has(id)) { notices.push(byId.get(id) || { id }); continue; }
      let n = byId.get(id) || null;
      try {
        if (budget.canCall(2)) {
          const d = await notice(id, { budget });
          n = { ...(n || {}), ...d, fit: n && n.fit };
          briefs[id] = buildBrief(d, { now: now(), profile: profile && profile.cpv ? profile : null });
        }
      } catch (e) { if (!n) throw e; }
      if (!n) throw new Error(`Notice ${id} is not in the last search and TED could not be reached; search again first.`);
      notices.push(n);
    }
    return createTenderIssues(requestJira, projectKey, notices, { briefs, source });
  }

  // Daily watch: every saved profile is searched; new notices (not seen before) are stored as the project's
  // shortlist, and with auto-create on, those scoring at least minScore become issues (max 10 a day per project).
  async function watchAll(requestJira, { budget = budgetFor('scheduled') } = {}) {
    const out = [];
    let cursor;
    do {
      let q = kvs.query().where('key', { condition: 'BEGINS_WITH', values: ['profile:'] }).limit(20);
      if (cursor) q = q.cursor(cursor);
      const page = await q.getMany();
      for (const { key, value } of page.results) {
        const projectKey = key.slice('profile:'.length);
        if (!value || !value.watch) { out.push({ projectKey, skipped: 'not watched' }); continue; }
        try {
          if (!budget.canCall(3)) { out.push({ projectKey, skipped: 'budget' }); continue; }
          const seen = new Set((await kvs.get(`seen:${projectKey}`)) || []);
          const r = await search(value, { budget, fresh: true });
          const fresh = r.notices.filter((n) => !seen.has(n.id));
          await kvs.set(`results:${projectKey}`, { ...r, notices: r.notices.slice(0, 50), newIds: fresh.map((n) => n.id) });
          await kvs.set(`seen:${projectKey}`, [...new Set([...r.notices.map((n) => n.id), ...seen])].slice(0, 2000));
          let issues = null;
          if (value.autoCreate) {
            const pick = fresh.filter((n) => n.fit.score >= (value.minScore ?? 60)).slice(0, 10).map((n) => n.id);
            if (pick.length) issues = await createIssues(requestJira, projectKey, pick, { budget, source: 'EU Tenders daily watch' });
          }
          out.push({ projectKey, total: r.total, new: fresh.length, issues });
        } catch (e) { out.push({ projectKey, error: String(e.message || e) }); }
      }
      cursor = page.nextCursor;
    } while (cursor);
    return out;
  }

  return { search, notice, brief, briefText, saveProfile, getProfile, lastResults, searchForProject, createIssues, watchAll, budgetFor };
}

export function shortlistText(r, { limit = 10 } = {}) {
  if (!r || !r.notices || !r.notices.length) return 'No open tenders match.';
  const lines = r.notices.slice(0, limit).map((n, i) =>
    `${i + 1}. [${n.fit ? n.fit.score : '?'}] ${n.title} · ${n.buyer || 'buyer n/a'} (${n.country}) · deadline ${n.deadline ? n.deadline.slice(0, 10) : 'n/a'} (${n.daysLeft ?? '?'} d) · ${n.id}${n.issueKey ? ' · in Jira ' + n.issueKey : ''} · ${n.url}`);
  return `${r.total} open notice(s) on TED; best ${Math.min(limit, r.notices.length)} by fit:\n${lines.join('\n')}`;
}
