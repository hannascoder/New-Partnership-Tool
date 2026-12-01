# Atlas documentation (moved here on 01.12.2026)

The Atlas (Audience Intelligence Atlas) is part of the Partnership Tool since December 2026. It lives in
**`site/atlas/`** and is reached through the menu item "Atlas". Plan and steps of the move:
`../ATLAS_INTEGRATION.md`. The documents in this folder were written for the old, separate Atlas repository
(`hannascoder/UN-Media-Consumption-Map-copy-2`) and are kept as they were written. **What changed:**

| In these documents | Now in the Partnership Tool |
|---|---|
| `index.html`, `topics.html`, `finder.html`, `compare.html`, `ask.html`, `ask-engine.js` | `site/atlas/...` |
| `assets/`, `data/` | `site/atlas/assets/`, `site/atlas/data/` |
| `scripts/`, `eval/` | `site/atlas/scripts/`, `site/atlas/eval/` (run commands from inside `site/atlas/`, e.g. `cd site/atlas && python3 scripts/validate_atlas.py`) |
| `.github/workflows/trend-engine.yml` etc. | `.github/workflows/atlas-trend-engine.yml` etc. (all 7 have the prefix `atlas-`; they run inside `site/atlas/`) |
| `worker/` (experimental, switched off) | `docs/atlas/worker-experimental/` (kept for reference, not deployed) |
| `README.md` | `ORIGINAL_README.md` |
| Hosting: GitHub Pages, address `...github.io/...` | Cloudflare Workers with static assets, with the rest of the tool: `.../atlas/` behind Cloudflare Access. Every push to `main` is published. The "address changes after handover" section in `HANDOVER.md` no longer applies. |
| Secret `MEDIACLOUD_API_KEY` in the old repository | Set again in this repository (Settings, Secrets and variables, Actions). Set 01.12.2026. |

Everything else (what runs by itself, the four gates, the yearly calendar, data rules: **never show an uncited number**)
is unchanged. Start with `HANDOVER.md`.

Two things are new compared with the old repository:
- The bots' commits and the Partnership Tool's own commits go to the same `main`. Every data commit publishes the site again (free).
- Failure alerts are GitHub issues with the label `automation`.

Files: `HANDOVER.md` (start here), `AUTOMATION.md`, `PLATFORM_DESIGN.md`, `DATA_SOURCES.md`, `DATA_SCHEMA.md`,
`SUPERVISOR_SUMMARY.md`, `AUDIT_*.md`, `PLAN.md`, `ACTION_ITEMS.md`, survey and Google Analytics papers (`SURVEY_*`, `GA*`).
