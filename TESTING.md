# Testing instructions (for the judges)

1. Install with the installation link into a Jira Cloud site. No configuration and no API key: the app only calls
   the public TED Search API of the EU Publications Office (`api.ted.europa.eu`).
2. Open any Jira project (a business project fits best, any project works) → sidebar → **Apps → EU Tenders**.
3. Click the preset **IT services · Benelux**, then **Search TED**. Expected: a table of open contract notices from
   Belgian, Dutch and Luxembourg buyers with a deadline at least 10 days away, ranked by fit (0–100), with deadline
   and days left, title linked to the official notice on ted.europa.eu, CPV label, buyer and estimated value when
   published. The data is live, so the exact notices change every day.
4. Click **Go/no-go brief** on any row. Expected: the notice's facts (procedure, value, duration, framework,
   languages, documents and submission links) and a checklist: working days left, language, size, commitment, one
   line per selection criterion when the notice lists them, price weight.
5. Tick two rows → **Track 2 selected as Jira issues**. Expected: two issues labelled `eu-tenders`, **due date =
   the submission deadline**, the checklist inside as a task list; the table shows their keys. Click again on a
   tracked notice's brief → **Track as Jira issue**: "Already tracked", nothing duplicated.
6. Try your own profile: CPV codes (short codes work: `72` = all IT services, `79530000` = translation),
   keywords (`cybersecurity, penetration test`), buyer countries (`FR, DE` or empty for all of Europe).
   **Save and watch daily** keeps it; the daily run stores new matches and, if the box is ticked, opens issues for
   new strong fits (fit ≥ 60, at most 10 a day).
7. Rovo (if your site has Rovo): Chat → Agents → **EU Tenders**. Try "Find open IT tenders in Belgium and
   Luxembourg", then "Brief me on notice <number from the table> and draft a go/no-go", then "Track it as a Jira
   issue in project KEY" (the agent asks to confirm before creating anything).

Note: TED limits bursts of requests. If a search says "TED did not answer in time (rate limit)", wait a minute and
click again; repeated searches are served from a 30-minute cache.
