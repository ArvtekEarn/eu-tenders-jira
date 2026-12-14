# EU Tenders: the video in one take (3:00, silent, captions added on YouTube)

Same rules as Sunset Radar's VIDEO.md (under 5 min, public on YouTube, real app in Jira, no third-party trademarks
or music, English; re-read 14 Dec 2026). Silent: `video/captions.srt` carries the words, including the Forge call-out.
Best recorded right after Sunset Radar, same browser setup.

## Before you press record (5 min)
1. **Two projects.** Dry run in one project, record in **another**: a tender tracked in a project is never created
   again there, so the take needs a project the dry run didn't touch. For the take, a business project fits the
   category best: Projects → Create project → Business → Project management → name `Bids`, key `BID` (2 min).
2. **Dry run (4 min)** in the first project: sidebar *Apps* → **EU Tenders** → **Cybersecurity · BE/FR/LU** →
   **Search TED** → *Go/no-go brief* on the top row → *Track as Jira issue* → Rovo → *Agents* → **EU Tenders**.
   Note the **notice number** of the top row (on its TED link, e.g. `863871-2026`): you type it in shot 8. The data
   is live: the rows change daily, so take the number today. The dry run also fills a 30-minute cache: record within
   30 minutes. Something red → `forge logs -e production` → send to earn, stop.
3. **Tab 2:** your site address followed by this:
   ```
   /issues/?jql=labels%20%3D%20eu-tenders%20ORDER%20BY%20created%20DESC
   ```
4. **Tab 1:** project `BID` → sidebar *Apps* → **EU Tenders**. F11. Stopwatch on the phone. Recorder as for Sunset
   Radar (`Win + Alt + R` / `Cmd + Shift + 5`).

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
- **A shot fails?** Record again from the start in another fresh project (or ask earn).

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
