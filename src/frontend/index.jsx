import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Stack, Inline, Heading, Text, Textfield, Button, DynamicTable, Lozenge, SectionMessage, Checkbox, Link, Spinner, Strong,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const BAND = { strong: 'success', possible: 'inprogress', weak: 'default' };
const STATUS = { ok: 'success', flag: 'removed', check: 'default' };
const STATUS_TEXT = { ok: 'ok', flag: 'flag', check: 'check' };

const money = (v) => {
  if (!v || !v.amount) return '—';
  const a = v.amount;
  return `${v.currency || 'EUR'} ${a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + ' M' : a >= 1e3 ? Math.round(a / 1e3) + ' k' : Math.round(a)}`;
};
const toForm = (p) => ({
  cpv: (p.cpv || []).join ? p.cpv.join(', ') : p.cpv || '',
  keywords: (p.keywords || []).join ? p.keywords.join(', ') : p.keywords || '',
  countries: (p.countries || []).join ? p.countries.join(', ') : p.countries || '',
  minDays: String(p.minDays ?? 7),
});

const head = { cells: [
  { key: 'pick', content: '' },
  { key: 'fit', content: 'Fit', isSortable: true },
  { key: 'deadline', content: 'Deadline', isSortable: true },
  { key: 'title', content: 'Tender', isSortable: true },
  { key: 'buyer', content: 'Buyer', isSortable: true },
  { key: 'value', content: 'Est. value', isSortable: true },
  { key: 'jira', content: 'Jira' },
] };

const App = () => {
  const [state, setState] = useState(null);
  const [form, setForm] = useState({ cpv: '', keywords: '', countries: '', minDays: '7' });
  const [results, setResults] = useState(null);
  const [picked, setPicked] = useState({});
  const [brief, setBrief] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [opts, setOpts] = useState({ watch: true, autoCreate: false, minScore: 60 });

  useEffect(() => {
    invoke('getState').then((s) => {
      setState(s);
      if (s.profile) { setForm(toForm(s.profile)); setOpts({ watch: s.profile.watch, autoCreate: s.profile.autoCreate, minScore: s.profile.minScore }); }
      if (s.results) setResults(s.results);
    });
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const preset = (p) => { setForm(toForm(p)); setResults(null); setBrief(null); setPicked({}); };

  const search = async () => {
    setBusy(true); setMsg(null); setBrief(null); setPicked({});
    const r = await invoke('search', { profile: form });
    setBusy(false);
    if (r.error) { setMsg({ appearance: 'error', text: r.error }); return; }
    setResults(r);
    if (!r.notices.length) setMsg({ appearance: 'information', text: 'No open tender matches. Try a shorter CPV code (e.g. 72 instead of 72212450), fewer countries, or fewer minimum days.' });
  };

  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await invoke('saveProfile', { profile: form, options: opts });
    setBusy(false);
    if (r.error) { setMsg({ appearance: 'error', text: r.error }); return; }
    setState({ ...state, profile: r.profile });
    setMsg({ appearance: 'success', text: `Saved. EU Tenders checks TED every day for this project${r.profile.autoCreate ? ` and creates issues for new tenders with fit ≥ ${r.profile.minScore}` : ''}.` });
  };

  const openBrief = async (id) => {
    setBusy(true); setMsg(null);
    const r = await invoke('brief', { id });
    setBusy(false);
    if (r.error) { setMsg({ appearance: 'error', text: r.error }); return; }
    setBrief(r.brief);
  };

  const create = async (ids) => {
    setBusy(true); setMsg(null);
    const r = await invoke('createIssues', { ids });
    setBusy(false);
    if (r.error) { setMsg({ appearance: 'error', text: r.error }); return; }
    const keys = Object.fromEntries([...r.created.map((c) => [c.id, c.key]), ...r.skipped.filter((s) => s.key).map((s) => [s.id, s.key])]);
    setResults({ ...results, notices: results.notices.map((n) => (keys[n.id] ? { ...n, issueKey: keys[n.id] } : n)) });
    setPicked({});
    const dup = r.skipped.filter((s) => s.key).map((s) => `${s.id} (${s.key})`).join(', ');
    const err = r.skipped.filter((s) => s.error).map((s) => `${s.id}: ${s.error}`).join('; ');
    setMsg({ appearance: err ? 'warning' : 'success', text: `Created ${r.created.length} issue(s)${r.created.length ? ': ' + r.created.map((c) => c.key).join(', ') : ''}, due on the submission deadline.${dup ? ' Already tracked: ' + dup + '.' : ''}${err ? ' Failed: ' + err : ''}` });
  };

  if (!state) return <Spinner label="Loading EU Tenders" />;
  const ids = Object.keys(picked).filter((k) => picked[k]);
  const rows = (results ? results.notices : []).map((n) => ({
    key: n.id,
    cells: [
      { key: 'pick', content: n.issueKey ? '' : <Checkbox label="" isChecked={!!picked[n.id]} onChange={(e) => setPicked({ ...picked, [n.id]: e.target.checked })} /> },
      { key: n.fit ? n.fit.score : 0, content: n.fit ? <Lozenge appearance={BAND[n.fit.band]} isBold={n.fit.band === 'strong'}>{`${n.fit.score}`}</Lozenge> : '—' },
      { key: n.deadline || 'z', content: n.deadline ? `${n.deadline.slice(0, 10)} · ${n.daysLeft} d` : '—' },
      { key: n.title, content: <Stack space="space.050"><Link href={n.url} openNewTab>{n.title.length > 110 ? n.title.slice(0, 107) + '…' : n.title}</Link><Text size="small">{`${n.cpvLabel || ''}${n.lots > 1 ? ` · ${n.lots} lots` : ''}`}</Text><Button appearance="subtle" spacing="compact" onClick={() => openBrief(n.id)}>Go/no-go brief</Button></Stack> },
      { key: n.buyer || '', content: `${(n.buyer || '—').slice(0, 60)} (${n.country})` },
      { key: n.value ? n.value.amount : 0, content: money(n.value) },
      { key: 'jira', content: n.issueKey ? <Lozenge appearance="success">{n.issueKey}</Lozenge> : '' },
    ],
  }));
  const strong = results ? results.notices.filter((n) => !n.issueKey && n.fit && n.fit.band === 'strong').map((n) => n.id) : [];

  return (
    <Stack space="space.200">
      <Text>Open EU public tenders from TED that fit your company, ranked by fit, tracked as Jira issues due on the submission deadline. CPV codes can be short (72 = all IT services). Countries are the buyer's (BE, NL, FR…).</Text>
      <Inline space="space.100" alignBlock="end" shouldWrap>
        {Object.entries(state.presets).map(([k, p]) => <Button key={k} appearance="subtle" onClick={() => preset(p)}>{p.label}</Button>)}
      </Inline>
      <Inline space="space.100" alignBlock="end" shouldWrap>
        <Box xcss={{ width: '220px' }}><Textfield label="CPV codes" value={form.cpv} onChange={set('cpv')} placeholder="72000000, 48" /></Box>
        <Box xcss={{ width: '300px' }}><Textfield label="Keywords" value={form.keywords} onChange={set('keywords')} placeholder="cybersecurity, penetration test" /></Box>
        <Box xcss={{ width: '160px' }}><Textfield label="Buyer countries" value={form.countries} onChange={set('countries')} placeholder="BE, LU" /></Box>
        <Box xcss={{ width: '110px' }}><Textfield label="Min. days left" value={form.minDays} onChange={set('minDays')} /></Box>
      </Inline>
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button appearance="primary" isDisabled={busy} onClick={search}>Search TED</Button>
        <Button isDisabled={busy} onClick={save}>Save and watch daily</Button>
        <Checkbox label="Daily watch creates issues for new strong fits (≥ 60)" isChecked={!!opts.autoCreate} onChange={(e) => setOpts({ ...opts, autoCreate: e.target.checked })} />
        {busy && <Spinner size="small" />}
      </Inline>
      {state.profile && <Text size="small">{`Watching since ${state.profile.savedAt.slice(0, 10)}: CPV ${state.profile.cpv.join(', ') || '—'} · keywords ${state.profile.keywords.join(', ') || '—'} · ${state.profile.countries.join(', ') || 'all countries'}`}</Text>}
      {msg && <SectionMessage appearance={msg.appearance}><Text>{msg.text}</Text></SectionMessage>}
      {brief && (
        <SectionMessage appearance={brief.flags >= 2 ? 'warning' : 'information'} title={`Go/no-go brief: ${brief.title.slice(0, 90)}`}>
          <Stack space="space.100">
            {brief.facts.map(([k, v]) => <Text key={k}><Strong>{`${k}: `}</Strong>{v}</Text>)}
            <Heading size="xsmall">{`Checklist · ${brief.flags} flag(s) · first read: ${brief.verdict}`}</Heading>
            {brief.checks.map((c, i) => <Inline key={i} space="space.100" alignBlock="start"><Lozenge appearance={STATUS[c.status]}>{STATUS_TEXT[c.status]}</Lozenge><Text>{`${c.item}: ${c.note}`}</Text></Inline>)}
            <Text size="small">{brief.disclaimer}</Text>
            <Inline space="space.100">
              <Button appearance="primary" isDisabled={busy} onClick={() => create([brief.id])}>Track as Jira issue</Button>
              <Button appearance="subtle" onClick={() => setBrief(null)}>Close</Button>
            </Inline>
          </Stack>
        </SectionMessage>
      )}
      {results && (
        <Stack space="space.100">
          <Heading size="small">{`${results.total} open tender(s) on TED · showing ${results.notices.length} · searched ${results.searchedAt.slice(0, 16).replace('T', ' ')} UTC`}</Heading>
          <Inline space="space.100" alignBlock="center">
            <Button appearance="primary" isDisabled={busy || !ids.length} onClick={() => create(ids)}>{`Track ${ids.length} selected as Jira issues`}</Button>
            <Button isDisabled={busy || !strong.length} onClick={() => create(strong.slice(0, 8))}>{`Track all ${Math.min(8, strong.length)} strong fits`}</Button>
          </Inline>
          <DynamicTable head={head} rows={rows} rowsPerPage={20} defaultSortKey="fit" defaultSortOrder="DESC" />
          <Text><Strong>Data:</Strong> TED Search API (Publications Office of the EU), contract notices with a future deadline. Ask the EU Tenders agent in Rovo to brief a notice or draft a go/no-go.</Text>
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
