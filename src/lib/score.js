// Fit score for a notice against a saved profile, and the go/no-go checklist built from a notice's facts.
// Deterministic and explainable: every point comes with a reason a bid manager can check.
import { formatMoney } from './ted.js';

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019\u2018`]/g, "'").toLowerCase();
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A keyword matches at the start of a word ("securite" also finds "securites"); a short one (4 letters or fewer,
// usually an acronym like SOC or CISO) only as a whole word, so "soc" does not match "social" or "associes".
export function keywordRegex(k) {
  const f = fold(k).trim();
  return new RegExp(`(^|[^a-z0-9])${reEsc(f)}${f.replace(/[^a-z0-9]/g, '').length <= 4 ? '(?![a-z0-9])' : ''}`);
}
const sig = (code) => String(code).replace(/0+$/, '') || String(code).slice(0, 2);

export function cpvMatch(profileCodes, noticeCodes) {
  let best = { level: 'none', code: null, matched: null };
  for (const p of profileCodes || []) {
    const ps = sig(p);
    for (const n of noticeCodes || []) {
      if (n === p) return { level: 'exact', code: n, matched: p };
      if (n.startsWith(ps) && best.level === 'none') best = { level: 'within', code: n, matched: p };
    }
  }
  return best;
}

export function keywordHits(keywords, notice) {
  const title = fold(`${notice.title} ${notice.cpvLabel}`);
  const body = fold(notice.description);
  const inTitle = []; const inBody = [];
  for (const k of keywords || []) {
    const re = keywordRegex(k);
    if (re.test(title)) inTitle.push(k); else if (re.test(body)) inBody.push(k);
  }
  return { inTitle, inBody };
}

export function scoreNotice(notice, profile) {
  const reasons = [];
  let pts = 0; let max = 0;
  if (profile.cpv && profile.cpv.length) {
    max += 40;
    const m = cpvMatch(profile.cpv, notice.cpv);
    if (m.level === 'exact') { pts += 40; reasons.push(`CPV ${m.code} is one of yours`); }
    else if (m.level === 'within') { pts += 30; reasons.push(`CPV ${m.code} falls under your ${m.matched}`); }
    else reasons.push('No CPV in your list (matched on text)');
  }
  if (profile.keywords && profile.keywords.length) {
    max += 60;
    const h = keywordHits(profile.keywords, notice);
    pts += (h.inTitle.length ? 40 + Math.min(10, (h.inTitle.length - 1) * 10) : 0) + Math.min(h.inTitle.length ? 10 : 20, h.inBody.length * 10);
    if (h.inTitle.length) reasons.push(`Title mentions ${h.inTitle.map((k) => `"${k}"`).join(', ')}`);
    if (h.inBody.length) reasons.push(`Description mentions ${h.inBody.map((k) => `"${k}"`).join(', ')}`);
    if (!h.inTitle.length && !h.inBody.length) reasons.push('Keywords only in the full notice text');
  }
  let factor = 1;
  if (notice.daysLeft == null) reasons.push('No tender deadline in the notice');
  else if (notice.daysLeft < 5) { factor = 0.5; reasons.push(`Only ${notice.daysLeft} day(s) left`); }
  else if (notice.daysLeft < 10) { factor = 0.8; reasons.push(`${notice.daysLeft} days left: tight`); }
  else reasons.push(`${notice.daysLeft} days left`);
  const score = max ? Math.round((100 * pts * factor) / max) : 0;
  const band = score >= 70 ? 'strong' : score >= 40 ? 'possible' : 'weak';
  return { score, band, reasons };
}

export function rankNotices(notices, profile) {
  return notices.map((n) => ({ ...n, fit: scoreNotice(n, profile) }))
    .sort((a, b) => b.fit.score - a.fit.score || (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9));
}

// ---- go/no-go brief ----
export const PROCEDURES = {
  open: 'Open procedure (anyone may submit a tender)',
  restricted: 'Restricted procedure (request to participate first, then invited tenders)',
  'neg-w-call': 'Competitive procedure with negotiation',
  'comp-dial': 'Competitive dialogue',
  innovation: 'Innovation partnership',
  'neg-wo-call': 'Negotiated without prior call',
  'oth-single': 'Other single-stage procedure',
  'oth-mult': 'Other multi-stage procedure',
};
const FRAMEWORK = {
  'fa-wo-rc': 'Framework agreement, without reopening of competition',
  'fa-w-rc': 'Framework agreement, with reopening of competition (mini-tenders later)',
  'fa-mix': 'Framework agreement, partly with reopening of competition',
  none: '',
};
const LANG = { ENG: 'English', FRA: 'French', NLD: 'Dutch', DEU: 'German', SPA: 'Spanish', ITA: 'Italian', POR: 'Portuguese', POL: 'Polish', SWE: 'Swedish', DAN: 'Danish', FIN: 'Finnish', ELL: 'Greek', CES: 'Czech', HUN: 'Hungarian', RON: 'Romanian', BUL: 'Bulgarian', SLK: 'Slovak', SLV: 'Slovenian', HRV: 'Croatian', LIT: 'Lithuanian', LAV: 'Latvian', EST: 'Estonian', MLT: 'Maltese', GLE: 'Irish' };

export const durationText = (du) => `${du.value} ${du.unit.replace(/s$/, '')}${du.value > 1 ? 's' : ''}`;

// Working days between now and the deadline (Mon–Fri, no holiday calendar).
export function workingDays(fromMs, toMs) {
  if (toMs == null || toMs <= fromMs) return 0;
  let n = 0; const d = new Date(fromMs); d.setUTCHours(12, 0, 0, 0);
  const end = new Date(toMs);
  while (d < end && n < 400) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6 && d <= end) n++; }
  return n;
}

export function buildBrief(d, { now = Date.now(), languages = ['ENG', 'FRA'], profile = null } = {}) {
  const facts = [
    ['Notice', `${d.id} · ${d.url}`],
    ['Title', d.title],
    ['Buyer', [d.buyer, d.city, d.countryName].filter(Boolean).join(', ')],
    ['Subject (CPV)', `${d.cpvLabel || ''}${d.cpv.length ? ` (${d.cpv.slice(0, 6).join(', ')})` : ''}`.trim()],
    ['Procedure', PROCEDURES[d.procedure] || d.procedure || 'not stated'],
    ['Contract type', d.nature || 'not stated'],
    ['Estimated value', d.value ? formatMoney(d.value) + (d.value.fromLots ? ` (sum of ${d.value.fromLots} lots)` : '') : 'not published'],
    ['Lots', String(d.lots)],
    ['Duration', d.duration ? durationText(d.duration) : 'not stated'],
    ['Framework', FRAMEWORK[d.framework] ?? d.framework ?? ''],
    ['Tender deadline', d.deadline ? `${d.deadline.slice(0, 16).replace('T', ' ')} UTC (${d.daysLeft} days left)` : 'not stated'],
    ['Languages', d.languages.map((l) => LANG[l] || l).join(', ') || 'not stated'],
    ['Documents', d.documentsUrl || 'see the notice'],
    ['Submit at', d.submissionUrl || 'see the notice'],
  ].filter(([, v]) => v);

  const checks = [];
  const add = (status, item, note = '') => checks.push({ status, item, note });
  const deadlineMs = d.deadline ? Date.parse(d.deadline) : null;
  const wd = workingDays(now, deadlineMs);
  if (deadlineMs == null) add('check', 'Deadline', 'No deadline in the notice data: read the documents.');
  else if (wd < 10) add('flag', 'Time to prepare', `${wd} working days left: enough only for a bid you have mostly written already.`);
  else add('ok', 'Time to prepare', `${wd} working days left.`);
  if (d.procedure === 'restricted' || d.procedure === 'neg-w-call' || d.procedure === 'comp-dial') add('check', 'Two stages', 'You first send a request to participate; check that deadline, it can come before the tender deadline.');
  if (profile) {
    const s = scoreNotice(d, profile);
    add(s.band === 'weak' ? 'flag' : 'ok', 'Scope fit', `Fit ${s.score}/100: ${s.reasons.join('; ')}.`);
  } else add('check', 'Scope fit', 'Is this work you already deliver? Compare the description and lots with your references.');
  const foreign = d.languages.filter((l) => !languages.includes(l));
  if (d.languages.length && foreign.length === d.languages.length) add('flag', 'Language', `Tenders accepted in ${d.languages.map((l) => LANG[l] || l).join(' or ')} only.`);
  else if (d.languages.length) add('ok', 'Language', `You can answer in ${d.languages.filter((l) => languages.includes(l)).map((l) => LANG[l] || l).join(' or ')}.`);
  if (d.value && d.value.amount) add('check', 'Size', `Estimated ${formatMoney(d.value)}. Buyers often ask for a yearly turnover of a multiple of the yearly value: check the selection criteria.`);
  else add('check', 'Size', 'No estimated value published: look for it in the documents (often in the price schedule or the framework ceiling).');
  if (d.duration && ((d.duration.unit.startsWith('year') && d.duration.value >= 3) || (d.duration.unit.startsWith('month') && d.duration.value >= 36))) add('check', 'Commitment', `Runs ${durationText(d.duration)}: can you staff it for the whole term?`);
  if (d.framework === 'fa-w-rc' || d.framework === 'fa-mix') add('check', 'Framework', 'Winning the framework does not guarantee orders: work comes through later mini-competitions.');
  (d.selection || []).forEach((s, i) => add('check', `Selection criterion ${i + 1}`, `Can you evidence it? ${s}`));
  if (!(d.selection || []).length) add('check', 'Selection criteria', 'Not in the notice data: they are in the tender documents.');
  const price = (d.award || []).filter((a) => a.type === 'price' && a.weight != null).reduce((a, b) => a + b.weight, 0);
  if (price >= 60) add('flag', 'Award', `Price weighs ${price}%: a price-driven tender.`);
  else if ((d.award || []).length) add('ok', 'Award', (d.award || []).map((a) => `${a.name}${a.weight != null ? ' ' + a.weight + '%' : ''}`).join(' · '));
  add('check', 'Documents', d.documentsUrl ? `Download and read the documents: ${d.documentsUrl}` : 'Find the documents through the notice page.');

  const flags = checks.filter((c) => c.status === 'flag').length;
  const verdict = flags >= 2 ? 'lean no-go' : flags === 1 ? 'check the flag first' : 'worth a closer look';
  return {
    id: d.id, title: d.title, url: d.url, facts, checks, flags, verdict,
    disclaimer: 'Built from the TED notice data only. Read the tender documents before deciding; this is a checklist, not legal advice.',
  };
}

export function briefText(b) {
  const icon = { ok: '✔', flag: '⚠', check: '☐' };
  return [
    `${b.title} (${b.id})`,
    ...b.facts.map(([k, v]) => `- ${k}: ${v}`),
    '',
    `Go/no-go checklist (${b.flags} flag(s), first read: ${b.verdict}):`,
    ...b.checks.map((c) => `${icon[c.status]} ${c.item}: ${c.note}`),
    '',
    b.disclaimer,
  ].join('\n');
}
