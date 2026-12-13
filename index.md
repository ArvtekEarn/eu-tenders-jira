---
title: EU Tenders for Jira — documentation
---
# EU Tenders for Jira

EU Tenders finds **open EU public tenders** on [TED](https://ted.europa.eu) (Tenders Electronic Daily, the EU's official
procurement journal) that fit your company's CPV codes, keywords and buyer countries, ranks them by an explained fit
score, briefs a notice with a **go/no-go checklist**, and tracks the bids you chase as **Jira issues due on the
submission deadline**. It is a free, open-source [Forge](https://developer.atlassian.com/platform/forge/) app (MIT).
Source: [github.com/ArvtekEarn/eu-tenders-jira](https://github.com/ArvtekEarn/eu-tenders-jira).

## Install and open
1. Install the app on your Jira Cloud site (site admin).
2. Open any project (a business project fits best) → sidebar **Apps** → **EU Tenders**.

No account, API key or configuration is needed: TED's search API is public.

## Search
Fill in any of:

| Field | Example | Notes |
|---|---|---|
| CPV codes | `72000000, 48` | Short codes cover a whole branch: `72` = all IT services, `79530000` = translation |
| Keywords | `cybersecurity, penetration test` | Searched in the full notice text; add the buyers' languages (`cybersécurité`, `cyberbeveiliging`) |
| Buyer countries | `BE, NL, LU` | Two- or three-letter codes; empty = all of Europe |
| Min. days left | `10` | Hides notices whose deadline is too close |

Or click a preset (**IT services · Benelux**, **Cybersecurity · BE/FR/LU**, **Translation · EU institutions & BE**),
then **Search TED**. The table shows open contract notices with: the **fit score** (0–100) and its reasons, the
deadline and days left, the title linked to the official notice, the CPV label and number of lots, the buyer, and the
estimated value when the buyer published one.

**Fit score.** CPV code exactly in your list: 40 points, under one of your codes: 30. A keyword in the title: 40
(+10 for a second one), in the description: 10 each. The total is scaled to 100 for the fields you filled in, then
×0.8 under 10 days left and ×0.5 under 5. Keywords of 4 letters or fewer (acronyms such as SOC) only match as whole
words. 70+ is a strong fit, 40–69 possible.

## Go/no-go brief
Click **Go/no-go brief** under a title. The brief lists the notice's facts (procedure, contract type, estimated value,
lots, duration, framework agreement, deadline, accepted languages, documents and submission links) and a checklist:

- time to prepare, in working days (flag under 10);
- two-stage procedures (request to participate first);
- scope fit against your saved profile;
- language (flag when tenders are accepted only in languages other than English or French);
- size and commitment (long contracts), framework agreements with mini-competitions;
- one line per selection criterion when the notice lists them;
- price weight (flag at 60 % or more).

First read: *worth a closer look* (no flag), *check the flag first* (one), *lean no-go* (two or more). The checklist is
built from the notice data only; it is **not legal advice**. Read the tender documents before deciding.

## Track in Jira
**Track as Jira issue** (in the brief), **Track N selected as Jira issues** (ticked rows) or **Track all strong fits**
creates one issue per notice: summary `Tender: <title> (<buyer>, <country>)`, **due date = submission deadline**,
labels `eu-tenders` and `ted-<number>`, the facts and links in the description, and the checklist as a Jira task list.
A notice already tracked in the project (any status) is never created again. If the project hides *Due date* on its
create screen, the issue is created without it and the date is added to the summary.

## Daily watch
**Save and watch daily** stores the profile for the project. Once a day the app searches TED again and keeps the new
matches as the project's shortlist. Tick **Daily watch creates issues for new strong fits (≥ 60)** to have issues
opened automatically (at most 10 a day per project).

## Rovo agent
The app adds a Rovo agent, **EU Tenders**, with four actions:

| Action | Does |
|---|---|
| `search-tenders` | Search open notices by CPV codes, keywords and countries, ranked by fit |
| `tender-brief` | Facts and go/no-go checklist of one notice (publication number, e.g. `861177-2026`) |
| `project-shortlist` | The project's saved profile and latest matches |
| `create-tender-issues` | Track notices as Jira issues (a CREATE action: Rovo asks you to confirm) |

Try: *"Find open IT tenders in Belgium and Luxembourg"*, then *"Brief me on notice 861177-2026 and draft a go/no-go"*.
The agent groups the checklist into blocking / to check / in favour, translates titles on request, and never invents
values that TED did not return.

## Limits
- TED limits bursts of requests. If a search says TED did not answer in time, wait a minute; repeated searches are
  served from a 30-minute cache (notice details: 12 hours).
- Contract notices only (not prior information or award notices). National-only tenders below the EU thresholds are
  often published only on national portals and are not in TED.

## Data and privacy
Searches go to the public [TED Search API](https://docs.ted.europa.eu/api/latest/index.html) of the Publications Office
of the European Union. Nothing else leaves Atlassian. See the [privacy policy](privacy.html).
TED data: © European Union, reused under the Commission's reuse policy (Decision 2011/833/EU).

## Permissions
- `read:jira-work`: read issue types and find the issues EU Tenders already created
- `write:jira-work`: create the issues
- `storage:app`: save the search profile, the latest results and caches
- egress `api.ted.europa.eu`: the TED Search API

## Support
Open an issue: [github.com/ArvtekEarn/eu-tenders-jira/issues](https://github.com/ArvtekEarn/eu-tenders-jira/issues).
Best-effort support; this is a free app.
