# EU Tenders for Jira

Forge app for Jira and Rovo: open EU public tenders from TED (Tenders Electronic Daily) matched to your CPV codes,
keywords and countries, ranked by an explained fit score, briefed with a go/no-go checklist, and tracked as Jira
issues due on the submission deadline. Codegeist 2026 entry (Apps for Business Teams, Best Agents bonus).

- `manifest.yml`: Jira project page, Rovo agent + 4 actions, daily trigger; one egress domain (`api.ted.europa.eu`)
- `src/lib/ted.js`: TED Search API v3 client (query building, normalisation, retries) · `src/lib/score.js`: fit
  score and go/no-go brief · `src/lib/jira.js`: issue creation · `src/service.js`: shared operations ·
  `src/index.js`: Forge handlers · `src/frontend/index.jsx`: UI Kit page · `prompts/agent.md`: Rovo agent prompt
- `npm test` (offline, recorded TED answers) · `npm run test:live` (real API, no key)
- Docs: `TESTING.md` (judges), `DEMO.md` (video shot list); planning notes (spec, submission facts, steps) are kept
  outside this repo
- `docs/`: user docs + privacy policy for GitHub Pages · `video/eu-tenders-preview.mp4`: 1:49 silent captioned preview
  (rebuild: `media/build/README.md`) · `scripts/check-manifest.cjs`: Forge's manifest validator without a login

Data: TED Search API, EU Publications Office (reuse allowed under the Commission's reuse policy; check before a
paid listing). The checklist is built from the notice data only and is not legal advice.

Built with AI coding agents; reviewed by the author. MIT licence.
