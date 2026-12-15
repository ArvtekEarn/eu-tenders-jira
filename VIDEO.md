# EU Tenders: the video in one take (3:00, silent, captions added on YouTube)

Same rules as Sunset Radar's VIDEO.md (under 5 min, public on YouTube, real app in Jira, no third-party trademarks
or music, English; re-read 14 Dec 2026). Silent: `video/captions.srt` carries the words, including the Forge call-out.
Best recorded right after Sunset Radar, same browser setup.

## Before you press record (2 min; changed 15 Dec 2026: no dry run, no second project needed)
The setup is HIS-STEPS step 9 in earn's repo (done together with Sunset Radar's); in short:
1. Same project as the Sunset Radar take (any project works; a business project fits the category a little better)
   → sidebar *Apps* → **EU Tenders** → **Cybersecurity · BE/FR/LU** → **Search TED**. **Don't track** anything here.
   Hover the top row's title and note its **notice number** (end of the TED link, e.g. `863871-2026`): you type it
   in shot 8. The data is live and the search is cached 30 minutes: record within 30 minutes. Something red →
   `forge logs -e production` (inside `eu-tenders-jira-main`) → send to earn, stop.
2. **Tab 2** is the same as for Sunset Radar (issues labelled `sunset-radar` or `eu-tenders`, newest first).
3. **Tab 1**: the EU Tenders page, F5 (empty page), F11. Stopwatch on the phone. Recorder as for Sunset Radar.

## Shot by shot
| # | Until | Do exactly this | Caption shown (in captions.srt) |
|---|---|---|---|
| 1 | 0:15 | EU Tenders page, empty. Don't touch anything. | Public tenders across Europe appear on TED every day. Bid teams find them by e-mail and copy deadlines by hand. |
| 2 | 0:35 | Click **Cybersecurity · BE/FR/LU** → **Search TED**. Wait for the table. | EU Tenders, for bid and sales teams: your CPV codes, keywords and countries. A live search of open notices, ranked by fit. |
| 3 | 0:55 | Move the mouse slowly over the first rows (fit, deadline · days left, buyer, value). Click the top title (TED opens in a new tab), look 3 s, close that tab. | Every fit score has its reasons. Every row links to the official notice. |
| 4 | 1:25 | Click **Go/no-go brief** on the top row. Scroll the facts and checklist slowly. | Go/no-go brief: working days left, language, size, commitment, selection criteria, price weight. |
| 5 | 1:45 | **Track as Jira issue** in the brief → *Close* → tick 2 more rows → **Track 2 selected as Jira issues**. The keys appear in the Jira column. | One Jira issue per tender, due on the submission deadline. |
| 6 | 2:05 | `Ctrl+Tab` to tab 2 → `F5` → click the top issue → show the due date, scroll to the checklist → `Ctrl+Tab` back. | The checklist travels with the issue. A tracked tender is never created twice. |
| 7 | 2:15 | Tick **Daily watch creates issues for new strong fits (≥ 60)** → **Save and watch daily**. | Save and watch daily: new strong fits can become issues automatically. |
| 8 | 2:40 | Top bar → **Rovo** → *Agents* → **EU Tenders** → type `Brief me on notice NUMBER and draft a go/no-go` (the number from the dry run) → Enter. Let it answer. | The same in Rovo: the EU Tenders agent reads the notice and drafts the go/no-go. |
| 9 | 2:55 | Close the Rovo panel. Leave the EU Tenders page on screen. | Built on Forge: Jira project page (UI Kit), Rovo agent with 4 actions, a daily scheduled trigger, Forge storage. |
| 10 | 3:00 | Stop recording. | Data: TED, EU Publications Office. No API key. Not legal advice. |

- **Rovo slow or missing?** Skip shot 8 (from 7 straight to 9, at 2:15) and upload `video/captions-no-rovo.srt`
  (2:35 video). Nothing to re-time.
- **TED says "rate limit"?** Wait one minute, click *Search TED* again (it is cached after that). In the take this
  shouldn't happen: the dry run filled the cache.
- **A shot fails?** Record again once from the start in another project (tracked tenders stay tracked in this one).

## Upload (5 min)
youtube.com → *Create* → *Upload video* → title:
```
EU Tenders for Jira: public tenders → Jira issues (Codegeist 2026)
```
→ *Not made for kids* → **Public** → *Publish* → copy the link. YouTube Studio → *Subtitles* → *Add language* →
English → *Upload file* → *With timing* → `video/captions.srt` (or `captions-no-rovo.srt`), in the folder you downloaded (`eu-tenders-jira-main\video`) → *Publish*. First line
of the description:
```
Turn on captions (CC) for the commentary.
```

*Fallback only:* `video/eu-tenders-preview.mp4` (1:49) is a replica of the UI fed with live data, not a Jira
recording.
