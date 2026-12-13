import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeNotices, normalizeProfile, buildQuery, normalizeNotice, normalizeDetail, parseDeadline, splitTitle, estimatedValue, formatMoney, tedSearch, searchNotices, fetchNotice, Budget, pickLang } from '../src/lib/ted.js';
import { NOW, SEARCH, rawById, fakeTed } from './helpers.js';

test('profile: short CPV codes padded, check digits dropped, ISO2 countries mapped, duplicates removed', () => {
  const p = normalizeProfile({ cpv: '72, 48000000-8, 72000000', keywords: 'Cloud, cloud, "pen test"', countries: 'be, LUX, NL', minDays: '10' });
  assert.deepEqual(p, { cpv: ['72000000', '48000000'], keywords: ['cloud', 'pen test'], countries: ['BEL', 'LUX', 'NLD'], minDays: 10 });
});

test('profile: readable errors for bad codes and empty profiles', () => {
  assert.throws(() => normalizeProfile({ cpv: 'abc', countries: 'Belgium' }), /"abc" is not a CPV code.*"Belgium" is not a country code/);
  assert.throws(() => normalizeProfile({ countries: 'BE' }), /at least one CPV code or one keyword/);
  assert.throws(() => normalizeProfile({ keywords: Array.from({ length: 11 }, (_, i) => 'kw' + i) }), /At most 10 keywords/);
});

test('query: injection characters stripped, OR groups parenthesised, deadline floor from minDays', () => {
  const q = buildQuery({ cpv: '72', keywords: 'cloud) OR (x, a"b', countries: 'BE', minDays: 7 }, NOW);
  assert.equal(q, 'classification-cpv IN (72000000) AND (FT~"cloud or x" OR FT~"a b") AND buyer-country IN (BEL) AND notice-type IN (cn-standard cn-social) AND deadline-receipt-tender-date-lot>=20261218 SORT BY publication-date DESC');
});

test('deadlines: date + time with offsets, Z, missing time = end of day', () => {
  assert.equal(new Date(parseDeadline('2027-01-12+01:00', '10:00:00+01:00')).toISOString(), '2027-01-12T09:00:00.000Z');
  assert.equal(new Date(parseDeadline('2029-02-15Z', '10:59:00Z')).toISOString(), '2029-02-15T10:59:00.000Z');
  assert.equal(new Date(parseDeadline('2026-12-28+01:00')).toISOString(), '2026-12-28T22:59:00.000Z');
  assert.equal(parseDeadline(null), null);
});

test('normalises a real TED notice (France, Fortinet maintenance)', () => {
  const n = normalizeNotice(rawById('863871-2026'), NOW);
  assert.equal(n.title, 'Maintenance des solutions Fortinet et Stormshield et prestations associées');
  assert.equal(n.cpvLabel, 'Software supply services');
  assert.equal(n.country, 'FRA');
  assert.equal(n.countryName, 'France');
  assert.equal(n.deadlineDate, '2027-01-12');
  assert.equal(n.daysLeft, 31);
  assert.equal(n.procedure, 'open');
  assert.equal(n.url, 'https://ted.europa.eu/en/notice/-/detail/863871-2026');
  assert.ok(n.buyer.length > 3);
});

test('every fixture notice normalises with an id, a title, a buyer country and a future deadline', () => {
  for (const raw of SEARCH.notices) {
    const n = normalizeNotice(raw, NOW);
    assert.match(n.id, /^\d+-2026$/);
    assert.ok(n.title && n.title !== n.id, n.id);
    assert.ok(n.country, n.id);
    assert.ok(n.daysLeft >= 7, `${n.id} ${n.deadline}`);
  }
});

test('values: procedure value first, else the sum of lots; formatting', () => {
  assert.deepEqual(estimatedValue(rawById('861812-2026')), { amount: 37500000, currency: 'EUR' });
  const lots = estimatedValue(rawById('861803-2026'));
  assert.equal(lots.fromLots, 6);
  assert.equal(lots.amount, 735000 + 64500 + 36000 + 69750 + 1077750 + 732900);
  assert.equal(estimatedValue(rawById('863871-2026')), null);
  assert.equal(formatMoney({ amount: 37500000, currency: 'EUR' }), 'EUR 38 M');
  assert.equal(formatMoney({ amount: 2100000, currency: 'EUR' }), 'EUR 2.1 M');
  assert.equal(formatMoney({ amount: 64500, currency: 'EUR' }), 'EUR 65 k');
});

test('title split and language picking', () => {
  assert.deepEqual(splitTitle('Belgium – IT services: consulting – Some – title'), { country: 'Belgium', cpvLabel: 'IT services: consulting', title: 'Some – title' });
  assert.equal(pickLang({ nld: ['A'], fra: ['B'] }), 'B');
  assert.equal(pickLang({ pol: 'X' }), 'X');
});

test('detail: selection and award criteria, duration, framework, decoded URLs', () => {
  const d = normalizeDetail(rawById('863871-2026'), NOW);
  assert.equal(d.selection.length, 4);
  assert.match(d.selection[0], /Fortinet et Stormshield/);
  assert.deepEqual(d.duration, { value: 48, unit: 'month' });
  assert.equal(d.framework, 'fa-wo-rc');
  assert.ok(d.submissionUrl.includes('&IDM=1914446') && !d.submissionUrl.includes('&amp;'));
  const be = normalizeDetail(rawById('832779-2026'), NOW);
  assert.deepEqual(be.languages, ['FRA', 'NLD']);
  assert.deepEqual(be.duration, { value: 4, unit: 'year' });
});

test('client: retries 429 then succeeds; gives up on 400; respects the budget', async () => {
  const slept = [];
  const t = fakeTed({ fail: [429, 503] });
  const r = await searchNotices({ cpv: '72' }, { fetchJson: t.fetchJson, now: NOW, sleep: async (ms) => slept.push(ms) });
  assert.equal(r.notices.length, 25);
  assert.equal(r.total, 399);
  assert.deepEqual(slept, [1500, 3000]);
  assert.equal(t.calls.length, 3);
  const bad = fakeTed({ fail: [400] });
  await assert.rejects(() => tedSearch({ query: 'x' }, { fetchJson: bad.fetchJson, sleep: async () => {} }), /TED HTTP 400/);
  const t3 = fakeTed({ fail: [429, 429, 429, 429] });
  await assert.rejects(() => tedSearch({ query: 'x' }, { fetchJson: t3.fetchJson, budget: new Budget({ maxCalls: 2 }), sleep: async () => {} }), /rate limit|429/);
  const msg = async () => ({ message: 'Query syntax error' });
  await assert.rejects(() => tedSearch({ query: 'x' }, { fetchJson: msg }), /TED rejected the search: Query syntax error/);
});

test('fetchNotice validates the publication number and accepts a ted- label', async () => {
  const t = fakeTed();
  await assert.rejects(() => fetchNotice('DROP TABLE', { fetchJson: t.fetchJson }), /not a TED publication number/);
  const d = await fetchNotice('ted-863871-2026', { fetchJson: t.fetchJson, now: NOW });
  assert.equal(d.id, '863871-2026');
  assert.equal(t.calls[0].query, 'publication-number=863871-2026');
  await assert.rejects(() => fetchNotice('1-2020', { fetchJson: t.fetchJson }), /No TED notice 1-2020/);
});

test('republished notices (same buyer and title) are merged, newest kept', () => {
  const a = normalizeNotice(rawById('861177-2026'), NOW);
  const b = { ...a, id: '853248-2026', title: a.title.toUpperCase() };
  const c = normalizeNotice(rawById('863871-2026'), NOW);
  const out = dedupeNotices([a, b, c]);
  assert.deepEqual(out.map((n) => n.id), ['861177-2026', '863871-2026']);
  assert.deepEqual(out[0].alsoPublishedAs, ['853248-2026']);
});

test('joint procurement: the buyer shown is the first one in a country the profile asked for', async () => {
  const { searchNotices } = await import('../src/lib/ted.js');
  const raw = { ...SEARCH.notices[0], 'buyer-country': ['SWE', 'BEL', 'BEL'], 'buyer-name': { eng: ['Agency in Stockholm', 'DG COMM', 'ECCC'] }, 'buyer-city': { eng: ['Solna', 'Brussels', 'Bucharest'] } };
  const fetchJson = async () => ({ notices: [raw], totalNoticeCount: 1 });
  const r = await searchNotices({ keywords: 'cloud', countries: 'BE, FR' }, { fetchJson, now: NOW, sleep: async () => {} });
  assert.equal(r.notices[0].country, 'BEL');
  assert.equal(r.notices[0].buyer, 'DG COMM');
  const all = await searchNotices({ keywords: 'cloud' }, { fetchJson, now: NOW, sleep: async () => {} });
  assert.equal(all.notices[0].country, 'SWE');
});
