# Rendering the preview video

```
node media/build/snapshot.mjs                         # real engine on the LIVE TED API → media/build/data.js
python3 media/build/video.py video/eu-tenders-preview.mp4 [/tmp/shots]   # needs: pip install imageio-ffmpeg playwright
```
`snapshot.mjs` runs `src/service.js` exactly as the app does (search with the Cybersecurity preset, brief of the top
notice, issue creation, duplicate check, saved profile, the Rovo action texts). Jira is replaced by the in-memory
stand-in from `test/helpers.js`, which records the exact REST payloads the app sends; the issue keys BID-1… come from
it. `app.html` is a static replica of `src/frontend/index.jsx` (neutral frame, no Atlassian logos), the issue view
renders the recorded ADF payload, and the Rovo panel shows the actions' real output (not an LLM answer).
The data is live: a new snapshot gives other notices, and the captions in `video.py` read their numbers from data.js.

Last render: 12 Dec 2026 12:03 UTC, 29 open notices for the preset, 1:49, 1280×720, H.264, no audio.
