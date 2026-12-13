import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNotice, normalizeDetail, normalizeProfile } from '../src/lib/ted.js';
import { cpvMatch, scoreNotice, rankNotices, buildBrief, briefText, workingDays } from '../src/lib/score.js';
import { NOW, SEARCH, rawById } from './helpers.js';

const all = () => SEARCH.notices.map((r) => normalizeNotice(r, NOW));

test('CPV match: exact, within a parent, none', () => {
  assert.equal(cpvMatch(['72000000'], ['72000000']).level, 'exact');
  assert.equal(cpvMatch(['72000000'], ['72212450']).level, 'within');
  assert.equal(cpvMatch(['72200000'], ['72100000']).level, 'none');
  assert.equal(cpvMatch(['48000000'], ['72000000', '48610000']).code, '48610000');
});

test('keywords in the title beat keywords in the description; accents folded', () => {
  const p = normalizeProfile({ keywords: 'securite, CISO' });
  const n = normalizeNotice(rawById('861177-2026'), NOW);
  const s = scoreNotice(n, p);
  assert.ok(s.score >= 60, JSON.stringify(s));
  assert.match(s.reasons.join(' '), /Title mentions "securite"/);
});

test('ranking an IT profile: software/IT notices above courier and sound equipment', () => {
  const p = normalizeProfile({ cpv: '72000000', keywords: 'software, cloud' });
  const ranked = rankNotices(all(), p);
  const pos = (id) => ranked.findIndex((n) => n.id === id);
  assert.ok(pos('860780-2026') > pos('859804-2026'), 'courier below Azure migration');
  assert.ok(ranked[0].fit.score >= ranked[ranked.length - 1].fit.score);
  for (const n of ranked) { assert.ok(n.fit.score >= 0 && n.fit.score <= 100); assert.ok(n.fit.reasons.length >= 1); }
});

test('tight deadlines lower the score', () => {
  const p = normalizeProfile({ cpv: '72000000' });
  const n = { ...normalizeNotice(rawById('861177-2026'), NOW) };
  const base = scoreNotice({ ...n, daysLeft: 20 }, p).score;
  assert.equal(scoreNotice({ ...n, daysLeft: 7 }, p).score, Math.round(base * 0.8));
  assert.equal(scoreNotice({ ...n, daysLeft: 3 }, p).score, Math.round(base * 0.5));
});

test('working days skip weekends', () => {
  // Fri 11 Dec 12:00 → Fri 18 Dec 23:00: Mon–Fri = 5
  assert.equal(workingDays(NOW, Date.parse('2026-12-18T23:00:00Z')), 5);
  assert.equal(workingDays(NOW, NOW - 1), 0);
});

test('brief of the French Fortinet notice: facts, one checklist line per selection criterion, French-only flag', () => {
  const d = normalizeDetail(rawById('863871-2026'), NOW);
  const b = buildBrief(d, { now: NOW, languages: ['ENG'] });
  const facts = Object.fromEntries(b.facts);
  assert.equal(facts.Procedure, 'Open procedure (anyone may submit a tender)');
  assert.equal(facts.Duration, '48 months');
  assert.match(facts['Tender deadline'], /2027-01-12 11:00 UTC \(31 days left\)/);
  assert.equal(b.checks.filter((c) => c.item.startsWith('Selection criterion')).length, 4);
  assert.ok(b.checks.some((c) => c.item === 'Language' && c.status === 'flag'));
  assert.ok(b.checks.some((c) => c.item === 'Commitment'));
  const fr = buildBrief(d, { now: NOW, languages: ['ENG', 'FRA'] });
  assert.ok(fr.checks.some((c) => c.item === 'Language' && c.status === 'ok'));
  assert.match(briefText(b), /Go\/no-go checklist/);
  assert.match(b.disclaimer, /not legal advice/);
});

test('brief flags little time, price-driven award and verdict', () => {
  const d = { ...normalizeDetail(rawById('832779-2026'), NOW), award: [{ name: 'Prix', type: 'price', weight: 70 }, { name: 'Qualité', type: 'quality', weight: 30 }] };
  const late = Date.parse('2026-12-20T12:00:00Z'); // Sun 20 Dec → Mon 28 Dec 10:00 = 6 working days
  const b = buildBrief(d, { now: late, languages: ['ENG'] });
  assert.ok(b.checks.some((c) => c.item === 'Time to prepare' && c.status === 'flag'));
  assert.ok(buildBrief(d, { now: NOW }).checks.some((c) => c.item === 'Time to prepare' && c.status === 'ok'), '11 working days from 11 Dec');
  assert.ok(b.checks.some((c) => c.item === 'Award' && c.status === 'flag'));
  assert.equal(b.verdict, 'lean no-go');
});

test('short keywords (acronyms) match whole words only; longer ones match word starts', async () => {
  const { keywordHits } = await import('../src/lib/score.js');
  const n = (title, description = '') => ({ title, cpvLabel: '', description });
  assert.deepEqual(keywordHits(['soc'], n('Prestations de nettoyage et services associés')).inTitle, []);
  assert.deepEqual(keywordHits(['soc'], n('Social and behavioural research')).inTitle, []);
  assert.deepEqual(keywordHits(['soc'], n('Mise en place d’un SOC managé')).inTitle, ['soc']);
  assert.deepEqual(keywordHits(['cybersecurite'], n('Audits de cybersécurité')).inTitle, ['cybersecurite']);
  assert.deepEqual(keywordHits(["sécurité de l'information"], n('Sécurité de l’information : RSSI')).inTitle, ["sécurité de l'information"]);
  assert.deepEqual(keywordHits(['security'], n('Insecurity of supply')).inTitle, []);
  assert.deepEqual(keywordHits(['cloud'], n('Cloud-diensten')).inTitle, ['cloud']);
});
