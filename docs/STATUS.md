# Status and next steps (handover, 06.11.2026 late evening)

Read this together with `CLAUDE.md`, `docs/BRIEFING.md`, `docs/KATEGORIEN.md`, `docs/BACKLOG.md`.

## Monthly outreach list (owner 11.12.2026, stages 1 + 2 built, dev branch, owner's check pending)
Plan, owner's answers, numbers, switch-on steps: `docs/OUTREACH_PLAN.md`. Built: generator (`pipeline/outreach/build.py`, `config/outreach.yaml`), sample lists Jan + Feb 2027 (`site/data/outreach/`), page `site/outreach.html` (Yes / No / Contacted, CSV + Excel), marks on all cards, monthly workflow `.github/workflows/outreach.yml`, shared private storage (Worker `/api/outreach` + KV, `pull_decisions.py`). Pending / Never are included as "status unclear" (owner 11.12.2026). **Open:** (1) switch on the shared storage: the owner creates a KV namespace (sends the id; Claude adds it to `wrangler.jsonc`), an API token and 3 GitHub secrets; this also switches on the shared UN Video releases list; (2) the Salesforce upload template of the colleague (attachment did not arrive: ask again) and how to mark records in Salesforce; (3) a new Salesforce export about monthly (manual, owner ok); (4) owner still has to say whether the outreach list goes into `main` (needed for the automatic list on 1 January 2027). 

## Duplicate review + idea "Groups" (owner 11.12.2026)
- 37 duplicates merged on the owner's "yes", 37 "no", 2 unsure, 88 not yet answered (private review page = artifact; answers are read with ArtifactData and written to `config/salesforce_duplicate_decisions.csv`). Merged into main 11.12.2026 (PR #92).
- **Groups built 11.12.2026, in main since 11.12.2026 (PR #93):** see CHANGELOG 2026-12-11 (b). `pipeline/build/groups.py` + `config/groups.yaml` (rules, platform list, `manual` families) + `reports/groups.md` (biggest families, small sample, web addresses that were NOT made a family: look at it after every update). Page: line "Part of the X family", button "Show the whole family" (`#grp=<key>`), Salesforce status of the best family member on the others. Open: switch "One card per organisation"; NGO families; region below country (e.g. Pacific / Mountain as a filter) is not possible yet. First idea and numbers were: stations with regional versions (PBS, PBS Kids Eastern/Central/Pacific/Mountain; BBC local radio; ABC Australia) should be found under one name in every filter and still show their region. Probe 11.12.2026: 3,042 website groups (12,680 of 69,937 media), but platforms (pluto.tv, zeno.fm, iheart.com) must be excluded. Proposal: field `group` (parent) + keep one card per feed, add "Part of PBS (N more)" with a button to show the whole family, optional switch "one card per organisation"; Salesforce status of the parent shown on all members. Needs the owner's decision first.

## Specific filters (owner 10.12.2026, built, NOT yet in main)
Everything below is built on branch `claude/serene-hawking-7w7z5u`; the owner still has to check it and say "lege es in main".
- **Defaults:** inside a filter group "ALL chosen" is the default (languages, channels, formats, platforms, networks, NGO type of work, topics/audience/UN profile), a switch "Must have ALL chosen ..." appears when 2+ are chosen. Groups always combine with AND. Hash keys `any=...` / `qa=...`.
- **Scope:** estimates only when marked "Estimate" (`config/rules.yaml` `scope.estimate`; new rule: radio station without TV/print = local). Scope unknown for public media 30 % -> 21 %. Boundaries ("From: ... To: ...") in `config/filter_help.yaml` (`scope_boundaries`), shown in fold-out "What counts here?" (`notes`). Numbers (not text) only possible for "countries reached"; local/province has no data.
- **Audience and UN profile stay strict** (evidence only). Salesforce facts add UN-profile values (`un_relationship`, `open_to_partner_content`, see `config/salesforce_categories.yaml` `un_profile`).
- **Other partners:** no new filters (owner), only Salesforce category groups + country/language/name.
- **Cards:** "Fits your search" chips (`matchLine`), line with website "last checked" (`wc`/`ck`), Salesforce export date, last search the partner appeared in, exported / mail draft opened (`site/assets/history.js`, localStorage `pf-history-v1`, only in the browser).
- **"Last searches" bar** under "Start from a UN mail or text" on all three pages (last 10, pin, rename, remove).
- **Search all pages** (`site/all.html`, `assets/all.js`): name + Salesforce category + region/country/language across media, NGOs, other partners; links back to the single pages.
- **Duplicates:** `pipeline/salesforce/dedupe.py` (runs at the end of `build.py` and in `salesforce-enrich.yml`) merges only sure ones (same registered domain, one same-country candidate, alike names): 11 merged; 164 possible ones listed in `reports/salesforce_possible_duplicates.md` for the owner's review.
- **Coverage report:** `pipeline/validate/filter_coverage.py` -> `reports/filter_coverage.md` (per filter group: how many partners have a value). Public media: reach 79 %, ownership 11 %, topics 87 %, audience 19 %, UN profile 9 %; Salesforce-only media: topics 15 %, website 49 %; NGOs: reach 55 %, topics 72 %; Other partners have no channel/reach/topic data (by design).
- **Open gaps:** ownership of 88 % of media unknown; size tier of Salesforce-only entries is "Micro" until a website is found; NGO scope for ~8,350 NGOs; Salesforce export is a one-off (data ages until the owner uploads a new one). The full download + website check runs in the scheduled update (3 January 2027).

## Disinformation Worldmap (owner 08.12.2026, step M1 built)
New page `site/desinfo-map.html` ("Disinformation Worldmap"), switch **Map | Trends** under the header (same on `site/desinfo.html`). Trends = the old page unchanged (Worldwide trends + Content gaps); its simple "Global map" tab was removed. Map = Atlas layout copied (`assets/dmap.css`, `assets/dmap.js`, nothing in `site/atlas/` changed): 3 top figures, period (7 days / 30 days / 12 months, default 12 months, owner's "weekly" answer read as: not tied to the day timeline), Absolute | Per million people (population from the public Atlas data), country list with search and regions, side panel with tabs Overview / Fact-checks / UN content / Local voices / Sources, CSV + print. Data = existing `site/data/desinfo/*.json` (daily); no new pipeline. Colour = quantile classes; grey = no data. Deep link `#c=NG`. Later (owner): more country information is added step by step as new tabs. Open: owner's check.

## UN Video releases page (04.12.2026)
Plan and the owner's decisions: `docs/RELEASES_PLAN.md` (steps R1-R4). **R1 built and merged 04.12.2026; R2 built 04.12.2026** (partner lists, export, side-by-side layout, yellow-pages loader); waiting for the owner's check of the lists. Done when: the 5 daily mails and the list give the
right cards in the right frames. Next: R2 recommendations + export, R3 mails per partner (.eml), R4 forwarding + private storage.

## Salesforce partners (owner 07.12.2026)
S2c 08.12.2026: PR #75 merged; website search extended (local open data + Brave Search with confirmation). Needs the owner to create a free Brave Search API key and add it as secret `BRAVE_API_KEY` (guide click by click), then re-run "Salesforce enrich". Honest numbers: Wikidata finds ~8 %, exact names in Radio Browser / iptv-org ~2 %; the rest needs a real search.
S1 built 07.12.2026 (see CHANGELOG): encrypted match list, badge, filter, ranking. Refresh: owner uploads a new report, run `SF_PASSPHRASE=... python pipeline/salesforce/build.py <report.xlsx>` (passphrase NOT in the repo). Decisions on the 67 "check" cases go into `config/salesforce_decisions.csv` (tool_id, salesforce_row, decision; ids only).
S2a built 07.12.2026 (CHANGELOG): 1,016 Current accounts as entries, decisions on the 67, export column. S2b built 07.12.2026 (all statuses added; enrichment workflow `salesforce-enrich.yml`, needs secret SF_PASSPHRASE; first real run still to be checked). Was: research website / language / topics for these entries (GitHub Actions run: Wikidata is blocked in the cloud session); then the other statuses. Original plan: add the ~2,200 accounts not in the tool as outlets / NGOs (research website, language, topics like the others; list of those that fit no category); they also have to stay private/encrypted or come from public sources. Open: Salesforce status column in the export.

## Next feature (24.11.2026): Get feedback
Plan and decisions: `docs/FEEDBACK_PLAN.md`. Steps F1 (page, list, mail), F1b (private Sheet + Worker), F2 (survey), F3 (evaluation). F1 built 24.11.2026 (demo data), waiting for the owner's check; then F1b.

## Atlas integration (30.11.2026)
Plan: `docs/ATLAS_INTEGRATION.md` (steps A1-A6). **A1 done 30.11.2026**: Atlas pages, `ask-engine.js`, `assets/`, `data/` copied unchanged to `site/atlas/` (40 files, 13 MB); all 5 pages load without errors locally. PR #57 (https://github.com/hannascoder/New-Partnership-Tool/pull/57). **A2 done 30.11.2026**: menu item "Atlas" on Media, NGOs, Disinformation, Get feedback; "Partner Finder" link first in the Atlas nav (all 5 Atlas pages). **A3 built 30.11.2026 (not yet run in the cloud)**: Atlas `scripts/` and `eval/` copied to `site/atlas/` (so every script's `Path(__file__).parent.parent` still points at the Atlas root = no code change); the 7 workflows are `.github/workflows/atlas-*.yml` with `defaults.run.working-directory: site/atlas` and artifact/trigger paths prefixed. Locally: validator exit 0, golden-100 98/2/0/0, strategy 18/18, market 73/73, conversational 28/28. **Cloud test 30.11.2026 (merged, PR #61):** code gates, refresh country data, refresh TV stations, trends pulse = green and committed to `main`; trend engine published data (`chore(trends)`) but ends red only at the Media Cloud freshness check (secret `MEDIACLOUD_API_KEY` not set yet -> issue #63); source watchdog's `keepalive` job failed (no checkout -> fixed with `working-directory: .`). Secret `MEDIACLOUD_API_KEY` set 01.12.2026: press job works (26 countries per run, stalest first, so all ~172 countries are fresh again after several daily runs). Watchdog green incl. keepalive.
**A4 done 01.12.2026**: the gates came along with A3 (`atlas-code-gates.yml`: validator + golden-100 + strategy + market + conversational; runs on pushes/PRs touching `site/atlas/**` and daily 12:00 UTC as backstop, because pushes by the bots' own token do not trigger workflows). Tested: intact data -> validator exit 0; a country removed from `countries.json` -> 7 errors, exit 1. Publication guard: refresh-data / TV refresh validate BEFORE committing; trend engine ends red + opens an issue (label `automation` created 01.12.2026) when a source goes stale. Still to check: the first scheduled run of the gates (12:00 UTC) shows up in the Actions list. **A5 done 01.12.2026**: Atlas documentation copied to `docs/atlas/` (HANDOVER, AUTOMATION, DESIGN, SOURCES ...), new index `docs/atlas/README.md` with the table of what moved/changed, links fixed, CLAUDE.md updated. **A6 decided 01.12.2026**: old Atlas site stays online in parallel (no redirect); the old repo's 7 workflows run in parallel for a few days, then the owner switches them off (checklist in docs/ATLAS_INTEGRATION.md, A6); old repo archived later. Reminder set for ~04.12.2026. Workflows/scripts/docs of the Atlas are NOT copied yet (A3-A5). The Atlas repo stays untouched and live.

## Atlas: Freedom on the Net 2026 integrated (01.12.2026, issue #64)
The 2026 edition covers only 38 countries (2025: 72): 37 are Atlas countries (Taiwan, 78, is not one of the 195). Values read from the official report PDF (regional + global rankings, cross-checked: counts and ranking agree); the scores page of freedomhouse.org answers 403 to automated requests and was not used. In `site/atlas/scripts/refresh_data.py`: `FREEDOM_HOUSE_FOTN_2026` (37) wins; the 2025 table stays only for the 34 countries 2026 does not cover, each labelled "2025". New: Gambia. 23 values change (e.g. Iran 13 -> 9). `check_source_editions.py` bumped to 2026. The data file `countries.json` is regenerated by the workflow `atlas-refresh-data.yml` (it starts by itself when `refresh_data.py` changes). Do NOT run `refresh_data.py` in the cloud session without access to api.worldbank.org: it overwrites `countries.json` with degraded data. Environment `New-Partnership-Tool` now also allows freedomhouse.org.

## Atlas integration finished (08.12.2026)
A6 done: the owner disabled GitHub Actions in the old Atlas repository (`UN-Media-Consumption-Map-copy-2`) and in the old Partner Finder repository (`Partnership-DGC-Atlas-Expansion`) on 08.12.2026 (Settings, Actions, General, Disable actions; reversible). The old Atlas site stays online in parallel (frozen data, no redirect); archiving the old repositories is left for later. The new repo's Atlas workflows were green on the days before (trend engine daily since 02.12., pulse, code gates, refresh data 07.12.). Open issues in the old repos (#1, #2) are irrelevant. Atlas upkeep from now: `docs/atlas/HANDOVER.md`; yearly source editions arrive as issues from the watchdog.

## Live
https://new-partnership-tool.hannacstevens.workers.dev (Cloudflare Access login). Every merge to `main`
is published automatically (only the PR *preview* builds fail; harmless).

## Done (all merged to main)
- Step 0–3: repo + login, config, fetchers (Wikidata, Radio Browser, iptv-org, Media Cloud, network
  pages, Wikidata owners, Atlas country data), merge with stable ids (`cache/id_map.json`).
- Step 4a org type, 4b ownership, 4c scope/reach/international broadcasters
  (`config/international_broadcasters.yaml`, `config/audience_groups.yaml` = proposal, owner may still review).
- Website preview + export list (PDF/Excel/Word, landscape/portrait), approved by the owner.
- Pipeline run order: `pipeline/README.md`. Raw data is committed by the "Fetch sources" workflow
  (`.github/workflows/fetch.yml`, runs on pushes to `step-*` / `ngo-*` branches and by hand).

## In progress
- **Step 4d topics + UN profile: built, waiting for the owner's check** (branch `claude/nice-bell-ois6qp`).
  Mapping tables per source in `config/sources/*.yaml` (`topics:` / `un_profile:`), rules in
  `config/rules.yaml` (section 4d), minority languages via `config/official_languages.csv` (Unicode CLDR).
  IFCN list is now read. Website: topic buttons, "Matches", switch "Only show topic and UN profile
  matches" (default off). Numbers and reasons: `reports/topics.md`.
  Honest result: 28 % of outlets have no topic in any source ("General news"); most SDG topics have
  0-150 outlets; "Solutions", "Development journalism", "Open to partner content" have no open source.
  The website check (next) and Covering Climate Now (CSV) are the main ways to fill this.
  Confirmed by the owner (06.11.2026): LGBTQ / African American media -> "Reduced inequalities";
  student newspapers / campus radio -> "Children & youth" + "Youth audience"; diaspora-language media
  (e.g. Vietnamese in the USA) -> "Reaches underserved audiences".
  outlets.json is now 21 MB (Cloudflare limit per file: 25 MiB) - watch this when NGOs are added.
- **Far-right exclusion: done (merged 06.11.2026).** Rule `exclude_far_right` in `config/rules.yaml`,
  evidence `raw/far_right/`. 46 outlets not shown (`reports/excluded_far_right.md`).
- **Branch `ngo-sources`** (NGOs, phase 2, owner wants them in): fetchers for ECOSOC iCSO (slow server,
  paging with cookies, resumes), UN Geneva list (~1,500, parsed), IATI (1,338 NGOs);
  `pipeline/normalize/ngos.py`. ECOSOC: plan to use the lists by field of activity / country instead
  of 6,000 profile pages. NGO filter design: `docs/BACKLOG.md`.

## Topic keywords (owner's decision 09.11.2026) - replaces "website check" as next step
The owner wants EVERY topic button to work: clicking e.g. SDG 5 must find media and NGOs connected
to the topic. Plan agreed, one step per session:
- **T1** keyword lists for all 38 topics in `config/topic_keywords.yaml` (hidden, not shown on the site),
  broad but specific, with exclusion words; only the **9 UN News languages** (Arabic, Chinese, English,
  French, Russian, Spanish, Hindi, Portuguese, Kiswahili). Owner reviews the English list.
  Status: questions to the owner asked 09.11.2026, waiting for answers before writing the lists.
  Owner's answers 09.11.2026:
  - Topics may always overlap. Women's sport -> Sports AND SDG 5. Gender identity -> SDG 5 too.
  - **The 169 SDG targets are the long-term reference** (owner sent the UN overview; official list:
    UN Statistics SDG API, unstats.un.org/SDGAPI, fetch via the workflow - blocked in the dev sandbox).
    Proposal: every SDG topic gets its targets as sub-topics (e.g. 5.2 violence against women),
    each with its own keyword list; owner asked about a fold-out sub-topic list and a typo-tolerant search.
  - New topic **Older persons / ageing** (to add in T1).
  - **All world languages matter** ("nothing may fall behind"); no colleague can proofread translations.
    Proposal: 9 hand-made languages + automatic labels in all languages from Wikidata (concept items).
  - Idea from the owner: a **Target audience** section (women, youth, farmers ...), see questions.
  - Done: "Existing UN relationship" is now the first value of "Member of" (not a UN profile button).
  Owner's answers 09.11.2026 (second round):
  - Sub-topics: NO bare numbers and no vague short names. Every sub-topic must say specifically what
    it is about, in plain language (away from the official wording, but complete). Keep the targets
    as the reference behind it. -> T1a: label proposal per target, owner reviews.
  - Sub-topics also for Human rights, Conflict & security, Migration, Humanitarian aid, Disasters,
    health-related beats; not for Sports, Religion, Culture.
  - Search bar: NOT now ("we develop that later"); precise filters instead. Kept in docs/BACKLOG.md.
  - LGBTQ+ (incl. sexual orientation) -> SDG 5, SDG 10, Human rights. Earlier proposals 1-36 accepted;
    no separate "Environment" button; "Member of" stays where it is.
  - **Target audience: built (first version)**, soft filter, section under Topics; replaces the UN
    profiles "Youth audience" and "Reaches underserved audiences". Owner wants it expanded long-term.
    Sources: iptv-org / Radio Browser / Wikidata (audience: tables), community media, minority languages,
    names (config/rules.yaml audience:). Later: Wikidata "intended public" (P2360), About pages (T3).
    Not yet in the export file (owner to decide: new column "Target audience"?).
- **T2** Wikipedia intro + Wikidata description for ~13,500 outlets, matched with the lists.
- **T3** website check part 1 (top 50 per country): menu/sections, About page, meta description
  -> keywords; also email contacts, social links, podcast, newsletter.
- **T4** specialist network lists (Covering Climate Now CSV, Earth Journalism Network, women in
  journalism, health, solutions journalism ... only open lists).
- **T5** NGOs: ECOSOC / IATI fields of work -> topics, same lists for NGO websites.
- **T6** website: order by strength, card shows the reason ("Climate section: .../environment").
Three strengths (agreed): **Focus** (topic is the main subject: name, About text), **Desk / section**
(own section in the menu), **Covers** (topic appears repeatedly in the text). One single word somewhere
does not count. Honest limits told to the owner: only coverage can be measured, not interest;
~20-30 % of websites block or need JavaScript; small topics (water, oceans, SDG 17) stay small.

## 09.11.2026 (evening): all topic buttons active (owner: "goal: all buttons active today")
- `config/topic_keywords.yaml`: 39 topics, 63 sub-topics in plain language (the SDG targets are only the
  reference, owner's decision: merged, no numbers), ~4,700 words in the 9 UN News languages, exclusions.
  Matcher `pipeline/classify/topic_text.py`: strengths main focus / own section / covers it.
- Texts: `raw/texts/` (Wikidata descriptions + Wikipedia intros, 28,409 items, 16,537 intros) and
  `raw/website_check/` (top 100 per country, ~11,500 sites; menu, About page, headlines, e-mails,
  social links, feeds). Workflow "Fetch texts" (`.github/workflows/texts.yml`).
- Website: button "SDG 5 Gender equality"; choosing it opens its sub-topics, all included until
  unticked; best match counts strength (focus 3, section 2, covers 1). Export: column "Target audience".
- Checking: `reports/topics.md` (numbers) and `reports/topics_sample.md` (random examples per topic).
- Older persons & ageing added as a topic. Search bar: later (BACKLOG).
- Result (website check of 11,457 sites, 8,359 answered): every topic button has matches; outlets
  without any topic down from 28 % to 22 %. Smallest: Life below water ~90, SDG 6 / SDG 12 ~120.
  Strength rule: "main focus" only from name, description, first sentence of Wikipedia / About page,
  or a source/network; menu entries of max. 4 words = "own section"; headlines need 2+ hits.
- Checkboxes "Hide outlets whose website did not answer" and "Only new" now work (all buttons active).
- Website data split into files of 25,000 outlets (site/data/outlets-N.json, listed in config.json), so the 25 MiB limit per file is no longer a problem.
- Known limits: mojibake names from Media Cloud (e.g. "â€“"); website check only top 100 per
  country so far (next runs: raise WEBSITE_MAX_RANK); audience groups do not use the texts yet.

## 09.11.2026 (late): owner's answers + built
- Ranking: equal match -> outlets based in the chosen country first (owner: yes).
- "Report an error" link on every card -> e-mail to the owner's own address (config: feedback_email).
- Built (owner: "go", order 1 -> 7 -> 4 -> 3 -> 2): "Open to partner content" from website hints
  (rules.yaml open_to_partner_content), contact page as fallback, shareable link (filters in the
  page address), error link, "Only active" checkbox (latest article from RSS/page dates).
  Website check v2 (contact page, partner-content links, latest article) runs for all ~59,000 sites.
- Owner chose option A for the strengths: Specialist / Has a section on it / Reports on it (+ note).
- 6 done: keyword names in 403 languages from Wikidata (raw/keyword_labels/, workflow keywords.yml);
  at most "Reports on it", needs 2 different words or a menu section; everyday words dropped by frequency.
- 8 done as far as open data allows: OCCRP network read (61 outlets); no open member lists for
  Solutions Journalism Network / GFMD / Earth Journalism Network (JavaScript pages or no list), so
  "Solutions" and "Development journalism" come from how outlets describe themselves (rules.yaml).
- 4e done: social media platform fold-out, "Also show outlets without channel information",
  no "step 4" notices left on the site; every filter button has data except WhatsApp.

## Step 5 (reports): built 09.11.2026, owner's decision pending
- `pipeline/validate/reports.py` -> reports/coverage.md (+ coverage_by_country.csv), sample.md,
  contradictions.md, changes.md. Owner decides which filters stay in v1 and whether AI (5b) is needed.
  Owner 09.11.2026: keep all filters (ownership: explained again, decision open). AI (5b): allowed NOW
  ("until February it may cost money, long-term it must be free") -> build with AI now, results stored
  in the repo so nothing costs after February; new outlets later get keyword matching only.
  Owner's answers: ownership buttons removed (only "Hide state-controlled" + owner names on cards);
  AI with Claude Opus 5.5, for ALL outlets, classifying topics/sub-topics, audiences, open to partner
  content, owner from imprint, each with a short reason. Open: owner asked whether it can run "over this
  account" (the Claude chat subscription) -> explained it needs an API account (console.anthropic.com),
  cost estimate ~300-500 $ for all with Opus 5.5 (batch); test with 100 outlets first.
- Owner thought buttons did not work: soft filters did not change the counter -> counter + divider added;
  owner: "Only show matches" ON by default.
- Owner (09.11.2026, later): no paid API for now ("erstmal nichts zahlen"; maybe another plan later).
  Instead Claude classifies the top 50 per country IN THE CHAT, country by country (pipeline/ai/README.md,
  cache/ai_classification.json). Done: COD (DR Congo, 50). Next: continue country by country (~9,750
  outlets in total; several sessions). Finds websites taken over by others (casino, travel guides).
- Full website check v2 in (59,436 sites): public contact 37 %, active 24 %, open to partner content 1,713,
  outlets without topic 13 %.
- Organisation types renamed (owner, 09.11.2026): "Newspaper, TV, radio or news site", "News agency
  (supplies other media)", "Public broadcaster (independent)", "Community radio & local media", "Fact-checker".
- AI reading order (owner): countries with the most outlets first. Done: COD, USA, BRA, ARG, CAN, ESP, DEU, MEX, FRA, CHN, IND, AUS, GBR, RUS, ITA, JPN, COL, IDN, NGA, POL, UKR, CHL, GRC, ZAF, ROU, TUR, NOR, FIN, SWE, CHE, NLD, PER, BEL, BGD, VEN, KOR, HUN, DOM, AUT, PRT, KEN, URY, GHA, PAK, VNM, BOL, CZE, BGR, PHL, ECU, DNK, KWT, THA, SRB, ISR, IRN, UGA, ALB, DZA (3,000 outlets).
  Next: TUR ... (order of outlet count).
- Right-wing media (owner, 10.11.2026: "ausblenden und rechte Medien wie Junge Freiheit auch"): the AI reading
  of the Wikipedia text marks far-right outlets ("far_right", 29 hidden, e.g. Junge Freiheit, OAN, Newsmax,
  Valeurs actuelles) and right-wing populist / party-aligned ones ("right_populist", 23, e.g. GB News, Aaj Tak,
  Die Weltwoche). Owner, 10.11.2026: "alles raus was rechts ist, auch die größeren" -> hide_right_wing_populist: true,
  plus 45 more found in the Wikipedia texts or well known (Fox News, Estadão, Veja, Jovem Pan, Epoch Times, Sky News
  Australia, Magyar Nemzet, Origo, Okdiario ...; reasons marked "general knowledge" where the text does not say it).
  Mainstream conservative media (Le Figaro, FAZ, Telegraph, Daily Mail, Bild, NY Post ...) stay for now - asked owner.
  List: reports/excluded_far_right.md. Country corrections (owner, 10.11.2026): UPI, Fox News Radio, Univision,
  Mexicanal -> USA; Gamereactor -> DNK; Azteca Guatemala -> GTM; i24NEWS -> ISR (overrides.csv).
- Platforms and non-media (Reddit, Google News, official gazettes ...) stay hidden (owner, 10.11.2026).
  The AI reading also hides entries that are not media or no longer published (reports/hidden_ai.md)
  and lists outlets that are probably in another country (reports/contradictions.md).
  Country corrections confirmed by the owner go into overrides.csv (field "country"): Miramar MOZ,
  Runner's World USA, Space ARG. Owner asked WHY non-media are hidden (answer: KATEGORIEN 0) - decision open.
- PR #15 merged 20:34 (everything up to the keyword labels). Not yet on main: menu entries in other
  languages = "Has a section on it", step 5 reports, data of the full website check (still running).

## NGOs (phase 2) - in progress since 10.11.2026
Owner's decisions 10.11.2026: box "Include NGOs in this search" under Organisation type (off by default);
NGO filters fold out (UN status incl. "Associated with UN DGC", "Only NGOs with ECOSOC status", type of work);
same filters as media (country, language, topics/SDGs, audience, contact, Top 10/50); classic NGOs only;
ALL ECOSOC NGOs also without status (note on the card); far-right NGOs and GONGOs not shown; mixed with
media on the site, separate section in the export; updated every 2 months (step 9); no national registers
(country filter works with the NGOs' own country). Config: config/ngo.yaml, config/sources/ecosoc_fields.yaml.
- Built: pipeline/ngo/build.py -> work/ngos.json -> site/data/ngos-N.json (loaded only when the box is ticked),
  finder.js (box, fold-out filters, NGO cards, export section "NGOs"). Reports: reports/ngos.md, ngos_excluded.md.
- Sources: UN Geneva (1,471) and IATI (1,339) in; ECOSOC iCSO (all lists + profiles, slow server, resumes;
  workflow "Fetch NGOs", re-run by hand until complete) and Wikidata NGOs (with a Wikipedia page) running.
  DESA COSP list refuses automatic downloads (HTTP 403): not worked around; owner may save it by hand.
- ECOSOC server mostly times out (10.11.2026: 1,607 orgs, 78 profiles in 5 h; 11.11.2026 run 4: server silent
  after 2 minutes for 5 hours). Fetcher now asks slowly (3 s between requests), stops a run after 20 minutes of
  silence, 2 h budget (repo is PRIVATE: GitHub free plan = 2,000 Actions minutes/month, owner to check usage).
  State 11.11.2026: 4,257 ECOSOC organisations listed, 191 profiles (~4,000 still to fetch). ECOSOC entries
  without a profile have no country and are not shown until their profile is read (or matched by unique name).
- Quality check 11.11.2026 (samples): schools, hospitals, clubs, museums, monasteries left out by Wikidata class
  words (config/ngo.yaml wikidata_not_ngo_class_words; service clubs like Rotary/Lions/Zonta kept); NGOs with UN
  accreditation (ECOSOC status, UN Geneva) are never left out as "not a classic NGO" (bar associations,
  Rotary ...); hand-checked exclusions (exclude.manual, e.g. FAIR); duplicates merged when names differ only by
  a bracket at the end ("Caritas Internationalis (…)"). Result: 6,961 NGOs shown.
- 11.11.2026: GitHub Actions minutes for the month are USED UP (private repo, 2,000 min). Workflows do not
  start until the monthly reset. Fetching continues from the cloud session (environment "New-Partnership-Tool"
  allows esango.un.org and unglobalcompact.org). UN Global Compact: owner wants it as an extra box like the
  NGOs; questions to the owner still open (ask again later), list readable page by page (robots.txt forbids
  only the search pages): ~25,700 participants, 12 per page.
- Owner 11.11.2026: ECOSOC type "Non-governmental organization" only for now (other types later, reminder);
  ECOSOC organisations without a readable profile (no country) are left out completely; raw data keeps all
  e-mail addresses (repository is public since 11.11.2026, owner's decision). ECOSOC is now fetched from the
  cloud session (server answers there; from GitHub it was silent for hours).
- 12.11.2026: ECOSOC COMPLETE (local run in the cloud session; GitHub runners get no answers after ~5 min):
  12,838 organisations of type NGO, 12,845 profiles read (some not public: HTTP 403, skipped). 16,536 NGOs shown
  (5,336 with ECOSOC consultative status, 5,858 only registered). The 60 lists by field of activity answer HTTP 500
  (skipped with ECOSOC_SKIP_KINDS=field); the fields are on the profile's "Activities" tab, not read yet.
- 12.11.2026: own NGO page (site/ngos.html, same script finder.js with <body data-mode="ngo">), switch Media | NGOs,
  NGO export layout (finder.js NGO_LAYOUT). ECOSOC "Activities" tab COMPLETE (12.11.2026, 11,828 profiles) - fetched in the cloud session
  (ECOSOC_ACTIVITIES=1; fields of activity -> topics, countries of activity, geographic scope, mission statement);
  rebuild NGOs when it is complete.
- 13.11.2026: UN Global Compact merged (pipeline/fetch/global_compact.py, list pages + profiles; search pages are
  forbidden by robots.txt, so initiatives cannot be read; sector is empty for almost all non-business participants).
  Page renamed "Organisations & NGOs"; filters org type, sector (hidden while < 50 entries), UN partner, all statuses.
- Known gaps: some state-close Russian organisations have no GONGO class in Wikidata; NGOs from Wikidata
  without an English label show their local name.
- Next: keep running 'Fetch NGOs' (gently) until ECOSOC is complete; AI reading of top NGOs per country later.

## 13.11.2026 (evening): full review of the filter ("prüfe den Filter komplett ... berichtige alles")
The owner asked for a complete critique and then for all findings to be corrected in one session
(exception to "one step per session"). Details in CHANGELOG.md (2026-11-13 evening). Summary:
- Owner's decisions 13.11.2026: box "Only news media" (default ON; pure sports / music / children's /
  religious channels hidden, rules.yaml `not_news`); "Hide state-controlled media" default ON; name search
  NOW (only names; the big search stays in the backlog); government websites and NGOs out of the media list
  (rules.yaml `not_media`, reports/not_media.md).
- Rules changed: topic strength (pipeline/classify/topic_text.py, rules.yaml `max_text_specialist`),
  UN profile words, scope (`regional_min_other_countries`), prominence / rank (rules.yaml `prominence`),
  name scripts (`name_scripts`), NGO strength (config/ngo.yaml `many_fields`), material (categories.yaml
  `platforms`). Stable ids fixed in pipeline/merge/merge.py (duplicate source keys get "#2").
- Website: site/assets/finder.js largely rewritten (one test per filter group -> live numbers on the buttons;
  foldable groups; active-filter bar; short cards with details; name search; several countries; copy link;
  "Top N" counted among the outlets that fit the other filters).
- The whole pipeline runs in the cloud session in about 10 minutes (classify.py ~8 min); no GitHub Actions needed.
- Owner 14.11.2026: "Existing UN partner" = ECOSOC status or UN Geneva only, WITHOUT the UN Global Compact
  (config/ngo.yaml un_partner; 7,780 -> 5,633 organisations).
- NOT changed (later): ~8,400 outlets are named like their web address (Media Cloud); ~11,600 outlets
  share a website with another entry (many are real network stations, some duplicates); scope unknown for
  37 % of outlets; e-mail only for 9 %; the UN status boxes on the NGO page overlap.
- Next: owner checks the live site; then continue with the agreed order (AI reading of further countries,
  step 5 decisions, step 8 Atlas link, step 9 automation).

## 14.11.2026: fewer, clearer filters + quality check (owner: "ja" to all, business + SDG 8 merged)
- Owner's question: are there too many filters, are they clearly separate, are outlets assigned well?
  Measured: several filters were the same list (see CHANGELOG); 36 % of the weak topic matches were wrong.
- **Quality check**: config/quality_sample.csv (200 random outlets, every topic judged ok / wrong by Claude
  from the stored evidence, not by opening each website) + pipeline/validate/quality.py -> reports/quality.md
  at every run. Honest limit: the rules were tuned on this same list, so the real error rate is somewhat
  higher than the report says; draw a second, fresh list to confirm (not done yet).
- Rules: rules.yaml `ignore_sections`, `ignore_sections_in_own_name`, `website_texts` (ignore_hosts, taken_over),
  `not_media.archive_hosts` / `description_words`; categories.yaml `hide_on`, `merged_into`,
  checkbox `weak_topic_matches`; topic_text.py (2 different words for "Reports on it").
- Known misses (right topics the rules do not find): specialist outlets in other languages, e.g.
  Landbrugsavisen (Danish farming paper) and Océans connectés only get "Reports on it".
- **OWNER'S PRIORITY (14.11.2026): "das Wichtigste ist, dass es sich selbst erhält und regelmäßig von alleine
  kostenlos und open source aktualisiert".**

## 14.11.2026 (evening): step 9 automation BUILT (owner: "alles ja"), first real run still to come
- `.github/workflows/update.yml` "Automatic update": cron on the 3rd of every month; full update in odd months
  (sources -> Wikidata -> texts/ECOSOC/Global Compact short try -> website check in 2 parts -> build -> safety
  brake -> commit to main), "still alive" commit in even months (GitHub disables schedules after 60 days
  without repository activity). Manual start: Actions -> Automatic update -> Run workflow.
- `pipeline/run.sh` (whole pipeline), `pipeline/automation/website_state.py` (cache/website_fails.json),
  `pipeline/automation/safety_brake.py` (site/data/stats.json vs last commit), carry-over of vanished outlets
  in `pipeline/build/site_data.py` (only with PF_SCHEDULED=1; cache/missing.json; card note "ms").
  Settings: config/rules.yaml `automation`.
- Decision made while building: "website failed" for hiding = the address no longer exists (DNS / connection
  refused). HTTP 403 / 429 / time-outs do not count - AFP, All India Radio and many others block robots.
- Tested locally: run.sh end to end, safety brake, dead-website counter, vanishing outlets over two simulated
  runs. NOT tested yet (only possible on GitHub after the merge): the workflow itself, the push to main by
  the workflow (fails if main is protected against direct pushes), Cloudflare publishing after a bot commit,
  how long the website check takes on GitHub. -> After the merge: start it once by hand and watch it.
- Not automatic by nature: AI reading (cache/ai_classification.json), hand corrections (overrides.csv),
  the 200-outlet check (config/quality_sample.csv: re-evaluated automatically, but new assignments are only
  listed as "not checked yet"), ECOSOC / Global Compact when their servers refuse GitHub.
- Still open from step 9 (CLAUDE.md "Access"): Cloudflare API token, e-mail code login for colleagues,
  list of allowed e-mails as a file. Not built.

## 16.11.2026: first real run of the automatic update - WORKS
- Run 43630405717 (manual start 14.11. 19:08 UTC, finished 15.11. 00:04 UTC, all jobs green): quick sources
  21 min, Wikidata 2 h 50 min, texts 23 min, website check 35 + 27 min (17,271 sites: the ones that failed
  before + new ones; the others were checked less than 50 days ago and skipped), build 18 min.
  The workflow CAN push to main (no branch protection in the way). Commit "Automatic update 2026-11-15:
  70,730 outlets, 18,594 organisations". Quality report unchanged (5 % wrong).
- Not proven yet: (1) that Cloudflare published after the bot's commit - the owner should look at the
  footer of the live site ("page built 2026-11-15 ..." or later); (2) a FULL website check on GitHub
  (about 71,000 sites; by the speed seen, 4-5 hours, two parts of 320 minutes are planned) - happens at the
  first scheduled run in January; (3) the schedule itself (first cron firing: 3 December = "still alive"
  only, 3 January = full update); (4) ECOSOC / Global Compact from GitHub (both ended in seconds because
  their data was fresh).
- Found and corrected (16.11.): merged entries were kept as "missing" duplicates (now compared by website
  and name); dead-website counts need 30 days between them (rules.yaml automation
  min_days_between_counted_checks); the counts of the 14.11. run were set back to 1.
- Observation: Radio Browser changes a lot (about 1,200 of its stations were gone after 5 days, others
  new). The "stay for one update" rule absorbs this; if the yearly loss looks too high, look at the
  Radio Browser include rules.

## 16.11.2026 (evening): "Start from a UN mail or text" - stage 1 BUILT, owner tests it
Owner's request: paste a UN mail (UN VIDEO UPDATE etc.) and get suggested media / NGOs. Answers:
pasting text is enough; media and NGOs stay on their two pages.
- Rules: `config/dropin.yaml` (limits, lines to skip, formats, extra topic words, place names per
  country). Build: `pipeline/build/dropin.py` -> `site/data/dropin.json` (also called by
  `site_data.py`, so the automatic update keeps it current). Page: `site/assets/finder-dropin.js`
  (`PartnerDropin.analyse(text, rules)` can be tested with node), box in `index.html` / `ngos.html`,
  hooks in `finder.js` (`window.PF.state / batch / apply`, events `pf-ready`, `pf-applied`).
- Choices made while building (owner may change them, all in `config/dropin.yaml`): media list = all
  outlets of the country + format, topic matches first, weak matches counted (with "only matches" the
  Lebanon test mail gave 2 outlets, now 97 with 6 matches first); NGO list = topic matches only (50);
  language found but not switched on; Jerusalem is not assigned to a country.
- Tested in the browser with the owner's sample mail and 5 invented texts. **Open:** the owner sends
  3-5 more real mails -> tune `skip_lines`, `places`, `extra_topic_words`.
- **30.11.2026: tuned with 11 more real texts (a UN video newsletter)**, see CHANGELOG. Test texts are not
  in the repo (only in the session). **Open question to the owner:** does the owner paste ONE story at a time,
  or a whole newsletter? A whole newsletter pasted at once gives a mixed result (3 countries, 2 topics of
  different stories); splitting it into stories (one result per story) is possible but not built.
- **Stage 2 BUILT 30.11.2026 (owner: "mach weiter mit stufe 2"):** button "Check the news of the last 7 days" in the
  box; GDELT DOC 2.0 API called from the browser (CORS is open, no key); query = country + strongest topic words
  (`gdeltQuery` in `finder-dropin.js`); articles matched to outlets by website domain (`matchOutlets`); marks on
  cards (`RECENT` in `finder.js`), listed first, box "only ... that reported". Probe results: `probe-gdelt.yml`
  (GitHub's machines are often refused with 429; 10-15 s per answer; 10-250 articles per search). Not in the export.
  Ideas if the owner wants more: also search in the 9 languages; add the recent article to the export; a second
  free source (e.g. Google News RSS).
- Ideas noted: use headline / contact of the pasted mail in the "Send mail" template.

## 17.11.2026: new page "Disinformation & fake news monitor" - PLAN written, nothing built
Owner's decisions and the step plan D0-D6: `docs/DESINFO_PLAN.md`. Owner answered both question rounds (17.11.2026). Next: D1. Findings (Atlas already has Google Trends + Wikipedia + GDELT daily data): see plan.
D1 (fetch + daily workflow `desinfo.yml`) and D2 (page `site/desinfo.html`, `site/assets/desinfo.js`: trends view, map, timeline, topic list, filters) BUILT 17.11.2026 on branch claude/quirky-albattani-um2yqd; D3 (UN check, gap list) next. Google key: entered by the owner 17.11.2026.
Topic detection improved 17.11.2026 (`config/desinfo_topic_synonyms.yaml`, ~180 topics with extra words in several languages; topics re-derived at every run from title + claim, claim kept in cache/ only). PR #35 merged 17.11.2026; later work is on the same branch and needs a new PR.
17.11.2026 evening: backfill, fact-checker discovery, 'about' countries, UN content + content-gap view BUILT (docs/DESINFO_PLAN.md, last section). Next: look at reports/desinfo_sources.md after the first full run (which UN feeds and fact-checker feeds work) and fix addresses.
18.11.2026: export (PDF/Word/Excel), topic links to the Partner Finder, AFP country rule and UNDP iVerify seeds built (docs/DESINFO_PLAN.md, last section). Next: owner reviews the topic mapping; UNDP iVerify team to name the live instances.
Old to-do: free Google API key (Fact Check Tools); apply for Google Trends API alpha (optional).

## 24.11.2026: "Reach & size" filter BUILT (owner's colleagues: find less well-known outlets and NGOs)
Owner's answers: scope better visible + also a well-known/size estimate; two levels (in one country /
several countries - worldwide, then local - province - national ...); "Unknown" button + estimate;
NGOs: local / national / international matter most; Excel/PDF/Word get a column "Size" (media).
Built: block "Reach & size" first in the filter list (both pages); new scope value `subnational`
(province / state); `size_tier` (config/categories.yaml, rules in config/rules.yaml) stored as `sz` 1/2/3;
estimates for unknown scope (config/rules.yaml `scope`, config/ngo.yaml `scope_estimate`), marked "Estimate".
To check by the owner: the thresholds of "Well-known / Mid-size / Small" (see numbers in CHANGELOG) and the
estimated scopes on a few cards. NGOs have no "Size" (no open figure); only scope.

## 01.12.2026: GDELT bulk-file probe (owner: "ja mach den gdelt test"; pain: activity wrongly shown as "no recent article")
Probe: `.github/workflows/probe-gdelt-gkg.yml` + `pipeline/validate/probe_gdelt_gkg.py` (reads 7 days of GDELT GKG files,
changes nothing). Result: technically easy (672 files, 2.5 GB, 41 s, no key) but thin: only 8,160 web domains in 7 days;
**3,891 of 58,404 outlets (6.7 %) seen** (Europe 2.8 %, Asia 3.3 %, Africa 3.9 %, Americas 10 %); would correct only ~2,000
"possibly inactive / no date" outlets. Topics: GDELT themes too coarse (no sport theme at all). NGOs: 556 of 18,063 names found,
some wrong ("News Network"). Unknown domains: mostly aggregators / press-release sites. => not worth building as a main source.
**Real cause of the owner's pain is in our own check:** `wd` ("website did not answer") is set for EVERY error. Of 15,647 errors
5,454 are really dead (address does not exist / refused) but 6,042 are sites that answered and only block us (403/429/401: 4,692,
certificate: 852, 5xx: 498), 1,607 timeouts, 1,598 "404", 946 other. Large outlets (Forbes, Business Standard, Vanguard, Arab News,
ANI ...) carry "did not answer" although GDELT sees hundreds of their articles. "(no recent article found)" (4,431 outlets) only means
the newest date found on the page is old (JS pages / no dates = absence of evidence). Proposal (owner to confirm): separate
"blocked our visit (site exists)" from "address does not exist" and "unclear"; reword "no recent article found"; keep the filter
"Hide ... did not answer" for dead ones only.

## Next steps (agreed order)
1. ~~4d topics + UN profile~~ (built, owner checks it).
2. **Topic keywords T1-T6** (above); the website check is part T3. **Website check** (owner prefers it as the long-term core): top 50 per country first, no AI:
   reachable?, contact email/page (owner wants email contacts), social links, podcast/newsletter,
   language, owner from imprint/about text.
3. **4e**: all filters finished, "Also show outlets without this information" everywhere.
4. NGOs into the pipeline and the site (same filters + "NGO" type, "Type of work", "Events/screenings").
5. Step 5 reports, 6–7 website v1, 8 Atlas link, 9 automation **every 2 months** (see CLAUDE.md), 10 test.

## Waiting for the owner
- Covering Climate Now: CSV download from the Airtable view (guide given 06.11.2026).
- Internal SDG Media Compact list; Podcast Index key (later); Model UN scope.
