"""Render the silent captioned preview video from app.html (real engine output on live TED data, replica UI).
Usage: python3 video.py OUT.mp4 [SHOTS_DIR]   (needs: pip install imageio-ffmpeg playwright; playwright install chromium)"""
import sys, pathlib, subprocess, tempfile, shutil, base64, json, re
import imageio_ffmpeg
from playwright.sync_api import sync_playwright
here = pathlib.Path(__file__).resolve().parent
out = pathlib.Path(sys.argv[1]).resolve()
shots = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None
D = json.loads(re.sub(r'^window\.ET = |;\s*$', '', (here / 'data.js').read_text()))
total, top, b = D['search']['total'], D['search']['notices'][0], D['brief']
k1, k2 = D['c1']['created'][0]['key'], [c['key'] for c in D['c2']['created']]
day = D['search']['searchedAt'][:10]
logo = 'data:image/svg+xml;base64,' + base64.b64encode((here / 'logo.svg').read_bytes()).decode()
T = lambda h1, p: f'<img src="{logo}" width="120"><h1>{h1}</h1>' + ''.join(f'<p>{x}</p>' for x in p)
flag = next((c for c in b['checks'] if c['status'] == 'flag'), None)
# (js, caption, seconds)
STEPS = [
 (f"title({T('EU Tenders for Jira', ['Open EU public tenders → ranked by fit → go/no-go brief → Jira issues', 'Forge app for Jira · Rovo agent'])!r})", '', 4),
 ("title(''); S.empty()", 'Public buyers publish thousands of tenders a month on TED, the EU’s procurement journal.', 5),
 ("S.empty()", 'Bid teams get them by e-mail and copy the deadlines into a sheet by hand.', 4),
 ("press('p-cy')", 'EU Tenders is a page in your Jira project. Pick a preset, or type CPV codes, keywords, countries.', 4.5),
 ("nocursor(); S.preset(); press('bSearch')", 'Here: cybersecurity work, buyers in Belgium, France and Luxembourg, at least 10 days left.', 5),
 ("nocursor(); S.busy()", 'Live search on the official TED API. No key, no setup.', 2.5),
 ("S.results(); scrollToId('res', 10)", f'{total} open notices, ranked by a fit score. Live data from {day}.', 5),
 ("S.hl(0)", 'Every score has its reasons: which keyword or CPV code matched, and the days left.', 5.5),
 ("press('b0')", 'Open a go/no-go brief on any notice.', 2.5),
 ("nocursor(); S.brief(); scrollToId('brief', 10)", 'The notice’s facts: buyer, procedure, framework, deadline, languages.', 5),
 ("document.getElementById('main').scrollTop += 230", 'Then a checklist built from them: time to prepare, language, size, criteria, price weight.' if not flag else f'Then a checklist built from them. Here a flag: {flag["note"].rstrip(".")}.', 6),
 ("press('bTrack1')", 'Track it in Jira.', 2),
 ("nocursor(); S.track1(); scrollToId('res', 10)", f'Issue {k1} created, due on the submission deadline.', 4),
 ("S.pick(); press('bTrackSel')", 'Tick two more…', 2.5),
 ("nocursor(); S.track2(); scrollToId('res', 10)", f'…{k2[0]} and {k2[1]}. The table shows what is already in Jira.', 4.5),
 ("S.again(); scrollToId('res', 10)", 'Track the first one again: already tracked, no duplicate.', 4),
 ("S.issue(0); document.getElementById('main').scrollTop = 0", 'Each issue carries the facts, the links and the go/no-go checklist as a task list.', 5.5),
 ("document.getElementById('main').scrollTop = 9999", 'The due date is the tender deadline, so the bid shows on your Jira calendar.', 4.5),
 ("S.empty(); S.preset(); S.results(); document.getElementById('main').scrollTop = 0; press('cAuto')", 'Save the profile: EU Tenders checks TED every day.', 3),
 ("nocursor(); S.auto(); S.save()", 'Optional: the daily run opens issues for new strong fits (fit ≥ 60, at most 10 a day).', 5),
 ("S.agent(1)", 'The same engine is a Rovo agent with 4 actions.', 4.5),
 ("S.agent(2); document.getElementById('main').scrollTop = 9999", 'Ask for a brief: the agent calls tender-brief and drafts the go/no-go from its checklist.', 6),
 ("S.agent(3); document.getElementById('main').scrollTop = 9999", 'Creating issues is a CREATE action: the agent asks before it writes.', 4.5),
 (f"title({T('EU Tenders for Jira', ['Data: TED Search API, Publications Office of the EU', 'A checklist from the notice data, not legal advice', 'Preview rendered from the app’s real engine on live TED data, outside Jira'])!r}); cap('')", '', 5),
]
tmp = pathlib.Path(tempfile.mkdtemp())
if shots: shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, record_video_dir=str(tmp), record_video_size={'width': 1280, 'height': 720})
    pg = ctx.new_page(); pg.goto((here / 'app.html').as_uri()); pg.wait_for_timeout(300)
    total_s = 0
    for i, (js, caption, sec) in enumerate(STEPS):
        pg.evaluate(js); pg.evaluate(f"cap({caption!r})")
        if shots: pg.wait_for_timeout(700); pg.screenshot(path=str(shots / f'{i:02d}.png')); pg.wait_for_timeout(int(sec * 1000) - 700)
        else: pg.wait_for_timeout(int(sec * 1000))
        total_s += sec
    ctx.close(); br.close()
webm = next(tmp.glob('*.webm'))
ff = imageio_ffmpeg.get_ffmpeg_exe()
subprocess.run([ff, '-y', '-loglevel', 'error', '-ss', '0.4', '-i', str(webm), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', '-an', str(out)], check=True)
shutil.rmtree(tmp)
print('video', out, 'planned seconds', total_s)
