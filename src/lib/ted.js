// TED (Tenders Electronic Daily) Search API v3 client: query building, normalisation, retries.
// Public API, no key: POST https://api.ted.europa.eu/v3/notices/search. Pure logic; fetchJson is injected.

export const TED_SEARCH = 'https://api.ted.europa.eu/v3/notices/search';
export const noticeUrl = (id) => `https://ted.europa.eu/en/notice/-/detail/${id}`;

export const LIST_FIELDS = [
  'publication-number', 'publication-date', 'notice-title', 'title-proc', 'buyer-name', 'buyer-country', 'buyer-city',
  'deadline-receipt-tender-date-lot', 'deadline-receipt-tender-time-lot', 'classification-cpv', 'notice-type',
  'procedure-type', 'contract-nature', 'estimated-value-proc', 'estimated-value-cur-proc', 'estimated-value-lot',
  'estimated-value-cur-lot', 'place-of-performance', 'description-proc', 'description-lot', 'title-lot', 'official-language',
];
export const DETAIL_FIELDS = [
  ...LIST_FIELDS, 'buyer-internet-address', 'submission-url-lot', 'document-url-lot', 'selection-criterion-lot',
  'selection-criterion-description-lot', 'award-criterion-type-lot', 'award-criterion-name-lot',
  'award-criterion-number-weight-lot', 'duration-period-value-lot', 'duration-period-unit-lot', 'framework-agreement-lot',
  'term-performance-lot', 'deadline-receipt-request-date-lot',
];

// ISO 3166 alpha-2 → alpha-3 for the countries that publish on TED (EU, EEA, candidates, CH, UK history).
const ISO2 = {
  AT: 'AUT', BE: 'BEL', BG: 'BGR', HR: 'HRV', CY: 'CYP', CZ: 'CZE', DK: 'DNK', EE: 'EST', FI: 'FIN', FR: 'FRA', DE: 'DEU',
  GR: 'GRC', EL: 'GRC', HU: 'HUN', IE: 'IRL', IT: 'ITA', LV: 'LVA', LT: 'LTU', LU: 'LUX', MT: 'MLT', NL: 'NLD', PL: 'POL',
  PT: 'PRT', RO: 'ROU', SK: 'SVK', SI: 'SVN', ES: 'ESP', SE: 'SWE', NO: 'NOR', IS: 'ISL', LI: 'LIE', CH: 'CHE', UK: 'GBR',
  GB: 'GBR', MK: 'MKD', RS: 'SRB', ME: 'MNE', AL: 'ALB', MD: 'MDA', UA: 'UKR', GE: 'GEO', TR: 'TUR', BA: 'BIH', XK: 'XKX',
};
const ISO3 = new Set(Object.values(ISO2));
export const COUNTRY_NAMES = {
  AUT: 'Austria', BEL: 'Belgium', BGR: 'Bulgaria', HRV: 'Croatia', CYP: 'Cyprus', CZE: 'Czechia', DNK: 'Denmark',
  EST: 'Estonia', FIN: 'Finland', FRA: 'France', DEU: 'Germany', GRC: 'Greece', HUN: 'Hungary', IRL: 'Ireland', ITA: 'Italy',
  LVA: 'Latvia', LTU: 'Lithuania', LUX: 'Luxembourg', MLT: 'Malta', NLD: 'Netherlands', POL: 'Poland', PRT: 'Portugal',
  ROU: 'Romania', SVK: 'Slovakia', SVN: 'Slovenia', ESP: 'Spain', SWE: 'Sweden', NOR: 'Norway', ISL: 'Iceland',
  LIE: 'Liechtenstein', CHE: 'Switzerland', GBR: 'United Kingdom',
};

const splitList = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).map((s) => String(s).trim()).filter(Boolean);

// Normalise what a user typed into a clean, safe search profile. Throws with a readable message on bad input.
export function normalizeProfile(input = {}) {
  const errors = [];
  const cpv = [];
  for (const raw of splitList(input.cpv)) {
    const digits = raw.replace(/\s+/g, '').replace(/-\d$/, '');
    if (!/^\d{2,8}$/.test(digits)) { errors.push(`"${raw}" is not a CPV code (2 to 8 digits, e.g. 72000000 or 72)`); continue; }
    const code = digits.padEnd(8, '0');
    if (!cpv.includes(code)) cpv.push(code);
  }
  const keywords = [];
  for (const raw of splitList(input.keywords)) {
    const k = raw.replace(/["\\()*?~{}[\]<>=]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
    if (k.length < 2) continue;
    if (!keywords.includes(k)) keywords.push(k);
  }
  const countries = [];
  for (const raw of splitList(input.countries)) {
    const up = raw.toUpperCase();
    const c = ISO2[up] || (ISO3.has(up) ? up : null);
    if (!c) { errors.push(`"${raw}" is not a country code (use BE or BEL, FR or FRA…)`); continue; }
    if (!countries.includes(c)) countries.push(c);
  }
  const minDays = Math.max(0, Math.min(120, parseInt(input.minDays ?? 7, 10) || 0));
  if (cpv.length > 20) errors.push('At most 20 CPV codes.');
  if (keywords.length > 10) errors.push('At most 10 keywords.');
  if (!cpv.length && !keywords.length && !errors.length) errors.push('Give at least one CPV code or one keyword.');
  if (errors.length) throw new Error(errors.join(' · '));
  return { cpv, keywords, countries, minDays };
}

const ymd = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');

// Expert query for the TED search API. Precedence is explicit (parentheses around every OR group).
export function buildQuery(profile, now = Date.now()) {
  const p = normalizeProfile(profile);
  const parts = [];
  if (p.cpv.length) parts.push(`classification-cpv IN (${p.cpv.join(' ')})`);
  if (p.keywords.length) parts.push(`(${p.keywords.map((k) => `FT~"${k}"`).join(' OR ')})`);
  if (p.countries.length) parts.push(`buyer-country IN (${p.countries.join(' ')})`);
  parts.push('notice-type IN (cn-standard cn-social)');
  parts.push(`deadline-receipt-tender-date-lot>=${ymd(now + p.minDays * 86400000)}`);
  return `${parts.join(' AND ')} SORT BY publication-date DESC`;
}

// ---- normalisation of TED's multilingual, per-lot arrays ----
const LANG_ORDER = ['eng', 'fra', 'deu', 'nld', 'spa', 'ita'];
export function pickLang(v, langs = LANG_ORDER) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v[0] == null ? '' : pickLang(v[0], langs);
  const keys = Object.keys(v);
  if (!keys.length) return '';
  const k = langs.find((l) => keys.includes(l)) || keys[0];
  const val = v[k];
  return Array.isArray(val) ? val.filter(Boolean).join(' / ') : String(val || '');
}
// All values in the best language, as an array (per-lot fields).
export function pickLangList(v, langs = LANG_ORDER) {
  if (v == null) return [];
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') return [v];
  const keys = Object.keys(v);
  if (!keys.length) return [];
  const k = langs.find((l) => keys.includes(l)) || keys[0];
  return [].concat(v[k] || []).map(String);
}
const uniq = (a) => [...new Set((a || []).filter((x) => x != null && x !== ''))];
const decode = (s) => String(s || '').replace(/&amp;/g, '&');

// "2027-01-12+01:00" + "10:00:00+01:00" → epoch ms. Missing time = end of that day.
export function parseDeadline(date, time) {
  if (!date) return null;
  const d = String(date).slice(0, 10);
  const dTz = String(date).slice(10) || 'Z';
  let iso;
  if (time && /^\d{2}:\d{2}/.test(time)) {
    const t = String(time).slice(0, 8).padEnd(8, ':00').slice(0, 8);
    const tTz = String(time).slice(8) || dTz;
    iso = `${d}T${t}${tTz}`;
  } else iso = `${d}T23:59:00${dTz}`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function toNumber(v) {
  const n = parseFloat(String(v).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function estimatedValue(raw) {
  const proc = toNumber(Array.isArray(raw['estimated-value-proc']) ? raw['estimated-value-proc'][0] : raw['estimated-value-proc']);
  const curProc = [].concat(raw['estimated-value-cur-proc'] || [])[0];
  if (proc) return { amount: proc, currency: curProc || [].concat(raw['estimated-value-cur-lot'] || [])[0] || 'EUR' };
  const lots = [].concat(raw['estimated-value-lot'] || []).map(toNumber).filter((x) => x);
  if (!lots.length) return null;
  return { amount: lots.reduce((a, b) => a + b, 0), currency: [].concat(raw['estimated-value-cur-lot'] || [])[0] || 'EUR', fromLots: lots.length };
}

export function formatMoney(v) {
  if (!v || !v.amount) return '';
  const a = v.amount;
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)} M` : a >= 1e3 ? `${Math.round(a / 1e3)} k` : String(Math.round(a));
  return `${v.currency || 'EUR'} ${s}`;
}

// TED's English notice-title is "Country – CPV label – original title".
export function splitTitle(engTitle) {
  const parts = String(engTitle || '').split(' – ');
  if (parts.length >= 3) return { country: parts[0], cpvLabel: parts[1], title: parts.slice(2).join(' – ') };
  return { country: '', cpvLabel: '', title: String(engTitle || '') };
}

export function normalizeNotice(raw, now = Date.now()) {
  const id = raw['publication-number'];
  const t = splitTitle((raw['notice-title'] && raw['notice-title'].eng) || '');
  const title = pickLang(raw['title-proc']) || t.title || pickLang(raw['notice-title']) || id;
  const times = [].concat(raw['deadline-receipt-tender-time-lot'] || []);
  const dl = [].concat(raw['deadline-receipt-tender-date-lot'] || [])
    .map((d, i) => ({ ms: parseDeadline(d, times[i] || times[0]), date: String(d).slice(0, 10) }))
    .filter((x) => x.ms != null);
  const deadlines = dl.map((x) => x.ms);
  const future = dl.filter((x) => x.ms >= now).sort((a, b) => a.ms - b.ms);
  const chosen = future[0] || dl.sort((a, b) => b.ms - a.ms)[0] || null;
  const deadline = chosen ? chosen.ms : null;
  const lots = Math.max(1, [].concat(raw['title-lot'] ? pickLangList(raw['title-lot']) : []).length, deadlines.length ? new Set([].concat(raw['deadline-receipt-tender-date-lot'])).size : 1);
  const country = uniq([].concat(raw['buyer-country'] || []))[0] || '';
  return {
    id,
    url: noticeUrl(id),
    title: title.replace(/\u200b/g, '').trim(),
    cpvLabel: t.cpvLabel,
    buyer: pickLang(raw['buyer-name']),
    city: pickLang(raw['buyer-city']),
    country,
    countryName: COUNTRY_NAMES[country] || t.country || country,
    publishedAt: raw['publication-date'] ? String(raw['publication-date']).slice(0, 10) : null,
    deadline: deadline ? new Date(deadline).toISOString() : null,
    deadlineDate: chosen ? chosen.date : null,
    daysLeft: deadline ? Math.floor((deadline - now) / 86400000) : null,
    cpv: uniq([].concat(raw['classification-cpv'] || [])),
    procedure: raw['procedure-type'] || '',
    nature: uniq([].concat(raw['contract-nature'] || []))[0] || '',
    value: estimatedValue(raw),
    lots,
    languages: uniq([].concat(raw['official-language'] || [])),
    description: (pickLang(raw['description-proc']) || pickLangList(raw['description-lot'])[0] || '').slice(0, 1200),
    noticeType: raw['notice-type'] || '',
  };
}

// Extra facts for the go/no-go brief (detail fields).
export function normalizeDetail(raw, now = Date.now()) {
  const base = normalizeNotice(raw, now);
  const selNames = [].concat(raw['selection-criterion-lot'] || []);
  const selDesc = pickLangList(raw['selection-criterion-description-lot']);
  const awardNames = pickLangList(raw['award-criterion-name-lot']);
  const awardTypes = [].concat(raw['award-criterion-type-lot'] || []);
  const awardWeights = [].concat(raw['award-criterion-number-weight-lot'] || []).map(toNumber);
  const durV = [].concat(raw['duration-period-value-lot'] || [])[0];
  const durU = [].concat(raw['duration-period-unit-lot'] || [])[0];
  return {
    ...base,
    buyerWebsite: [].concat(raw['buyer-internet-address'] || [])[0] || '',
    submissionUrl: decode([].concat(raw['submission-url-lot'] || [])[0]),
    documentsUrl: decode([].concat(raw['document-url-lot'] || [])[0]),
    selection: uniq(selDesc.length ? selDesc : selNames).slice(0, 12).map((s) => s.slice(0, 400)),
    award: awardNames.map((name, i) => ({ name: name.slice(0, 200), type: awardTypes[i] || '', weight: awardWeights[i] ?? null })).slice(0, 12),
    awardTypes: uniq(awardTypes),
    duration: durV ? { value: Number(durV), unit: String(durU || '').toLowerCase() } : null,
    framework: uniq([].concat(raw['framework-agreement-lot'] || []))[0] || '',
    terms: pickLangList(raw['term-performance-lot'])[0] ? pickLangList(raw['term-performance-lot'])[0].slice(0, 600) : '',
    requestDeadline: [].concat(raw['deadline-receipt-request-date-lot'] || [])[0] ? parseDeadline([].concat(raw['deadline-receipt-request-date-lot'])[0]) : null,
  };
}

// ---- HTTP with retries (TED answers 429 after a short burst) ----
export class Budget {
  constructor({ ms = 20000, maxCalls = 20, clock = Date.now } = {}) { this.clock = clock; this.end = clock() + ms; this.left = maxCalls; }
  canCall(n = 1) { return this.left >= n && this.clock() < this.end; }
  take() { this.left -= 1; }
  remainingMs() { return this.end - this.clock(); }
}

const sleepReal = (ms) => new Promise((r) => setTimeout(r, ms));

export async function tedSearch(body, { fetchJson, budget = new Budget(), sleep = sleepReal, retries = 3 } = {}) {
  let wait = 1500;
  for (let attempt = 0; ; attempt++) {
    if (!budget.canCall()) throw new Error('TED did not answer in time (rate limit). Try again in a minute.');
    budget.take();
    try {
      const res = await fetchJson(TED_SEARCH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res) throw Object.assign(new Error('TED returned no data'), { status: 404 });
      if (res.message && !res.notices) throw Object.assign(new Error('TED rejected the search: ' + String(res.message).slice(0, 200)), { status: 400 });
      return res;
    } catch (e) {
      const retriable = e.status === 429 || (e.status >= 500) || e.name === 'AbortError' || e.code === 'ETIMEDOUT';
      if (!retriable || attempt >= retries || budget.remainingMs() < wait + 3000) throw e;
      await sleep(wait);
      wait *= 2;
    }
  }
}

export async function searchNotices(profile, { fetchJson, now = Date.now(), limit = 50, budget, sleep } = {}) {
  const query = buildQuery(profile, now);
  const res = await tedSearch({ query, fields: LIST_FIELDS, limit, page: 1, scope: 'ACTIVE', paginationMode: 'PAGE_NUMBER' }, { fetchJson, budget, sleep });
  const want = normalizeProfile(profile).countries;
  // Joint procurements list several buyers: show the first one in a country the user asked for.
  const notices = (res.notices || []).map((raw) => {
    const n = normalizeNotice(raw, now);
    const all = [].concat(raw['buyer-country'] || []);
    const i = want.length ? all.findIndex((c) => want.includes(c)) : -1;
    if (i > 0) {
      const names = pickLangList(raw['buyer-name']); const cities = pickLangList(raw['buyer-city']);
      Object.assign(n, { country: all[i], countryName: COUNTRY_NAMES[all[i]] || all[i] });
      if (names.length === all.length) n.buyer = names[i];
      if (cities.length === all.length) n.city = cities[i];
    }
    return n;
  });
  return { query, total: res.totalNoticeCount ?? notices.length, notices: dedupeNotices(notices) };
}

// Buyers republish a notice (corrigendum, new deadline) under a new publication number. Results come newest
// first, so the first one seen per (buyer, title) is kept and the older numbers are listed on it.
export function dedupeNotices(notices) {
  const seen = new Map(); const out = [];
  for (const n of notices) {
    const k = `${n.buyer}|${n.title}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\W+/g, ' ').trim();
    if (seen.has(k)) { seen.get(k).alsoPublishedAs.push(n.id); continue; }
    const m = { ...n, alsoPublishedAs: [] };
    seen.set(k, m); out.push(m);
  }
  return out;
}

export const isNoticeId = (s) => /^\d{1,8}-\d{4}$/.test(String(s || '').trim());

export async function fetchNotice(id, { fetchJson, now = Date.now(), budget, sleep } = {}) {
  const pid = String(id || '').trim().replace(/^ted-/i, '');
  if (!isNoticeId(pid)) throw new Error(`"${id}" is not a TED publication number (e.g. 863871-2026).`);
  const res = await tedSearch({ query: `publication-number=${pid}`, fields: DETAIL_FIELDS, limit: 1, page: 1, scope: 'ALL', paginationMode: 'PAGE_NUMBER' }, { fetchJson, budget, sleep });
  const raw = (res.notices || [])[0];
  if (!raw) throw new Error(`No TED notice ${pid}.`);
  return normalizeDetail(raw, now);
}
