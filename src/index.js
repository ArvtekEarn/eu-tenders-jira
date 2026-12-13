// Forge entry points: Jira page resolver, Rovo actions, daily watch.
import ResolverModule from '@forge/resolver';
// "type": "module" + a CommonJS package: accept both interop styles so the bundler's choice cannot break the app.
const Resolver = ResolverModule.default || ResolverModule;
import { fetchJson, kvs, asUserJira, asAppJira } from './forge.js';
import { makeService, shortlistText, PRESETS } from './service.js';
import { briefText } from './lib/score.js';

const svc = makeService({ fetchJson, kvs });
const fail = (e) => ({ error: String((e && e.message) || e) });
const keyOf = (context) => context.extension.project.key;

// ---- UI resolver (Jira project page) ----
const resolver = new Resolver();
resolver.define('getState', async ({ context }) => {
  const projectKey = keyOf(context);
  const [profile, results] = await Promise.all([svc.getProfile(projectKey), svc.lastResults(projectKey)]);
  return { projectKey, profile: profile || null, results: results || null, presets: PRESETS };
});
resolver.define('search', async ({ payload, context }) => {
  try { return await svc.searchForProject(keyOf(context), payload.profile, { requestJira: asUserJira() }); } catch (e) { return fail(e); }
});
resolver.define('saveProfile', async ({ payload, context }) => {
  try { return { profile: await svc.saveProfile(keyOf(context), payload.profile, payload.options || {}) }; } catch (e) { return fail(e); }
});
resolver.define('brief', async ({ payload, context }) => {
  try { return await svc.brief(payload.id, { projectKey: keyOf(context) }); } catch (e) { return fail(e); }
});
resolver.define('createIssues', async ({ payload, context }) => {
  // UI calls have 25 s: issues for up to 8 notices per click get the full checklist.
  try { return await svc.createIssues(asUserJira(), keyOf(context), payload.ids, { budget: svc.budgetFor('ui') }); } catch (e) { return fail(e); }
});
export const handler = resolver.getDefinitions();

// ---- Rovo actions ----
const projectFrom = (p) => String(p.projectKey || (p.context && p.context.jira && p.context.jira.projectKey) || '').toUpperCase().trim();
const ids = (v) => String(v || '').split(/[\s,;]+/).filter(Boolean);

export async function searchTendersAction(payload) {
  try {
    const r = await svc.search({ cpv: payload.cpv, keywords: payload.keywords, countries: payload.countries, minDays: payload.minDays }, { budget: svc.budgetFor('action') });
    return shortlistText(r, { limit: 10 }) + `\nTED query: ${r.query}`;
  } catch (e) { return 'Error: ' + fail(e).error; }
}

export async function tenderBriefAction(payload) {
  try {
    const { brief } = await svc.brief(payload.publicationNumber || payload.id, { projectKey: projectFrom(payload) || null, budget: svc.budgetFor('action') });
    return briefText(brief);
  } catch (e) { return 'Error: ' + fail(e).error; }
}

export async function projectShortlistAction(payload) {
  const projectKey = projectFrom(payload);
  if (!projectKey) return 'Error: give a Jira project key.';
  const [profile, results] = await Promise.all([svc.getProfile(projectKey), svc.lastResults(projectKey)]);
  if (!results) return `No tender search saved for ${projectKey}. Open the project's "EU Tenders" page, set CPV codes or keywords and search first.`;
  const p = profile ? `Profile: CPV ${profile.cpv.join(', ') || '-'}; keywords ${profile.keywords.join(', ') || '-'}; countries ${profile.countries.join(', ') || 'all'}; daily watch ${profile.watch ? 'on' : 'off'}.\n` : '';
  return `${p}Last search ${results.searchedAt}${results.newIds && results.newIds.length ? ` (${results.newIds.length} new since the previous day)` : ''}.\n` + shortlistText(results, { limit: 10 });
}

export async function createTenderIssuesAction(payload) {
  try {
    const projectKey = projectFrom(payload);
    const { created, skipped } = await svc.createIssues(asUserJira(), projectKey, ids(payload.publicationNumbers), { budget: svc.budgetFor('action') });
    return `Created ${created.length} issue(s): ${created.map((c) => `${c.key} (${c.id}${c.due ? ', due ' + c.due : ''})`).join(', ') || 'none'}. Skipped ${skipped.length}${skipped.length ? ': ' + skipped.map((s) => s.id + (s.key ? ' already in ' + s.key : ' ' + s.error)).join(', ') : ''}.`;
  } catch (e) { return 'Error: ' + fail(e).error; }
}

// ---- Daily watch ----
export async function dailyWatch() {
  const out = await svc.watchAll(asAppJira());
  console.log('EU Tenders watch', JSON.stringify(out).slice(0, 4000));
  return out;
}
