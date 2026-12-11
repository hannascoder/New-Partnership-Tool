# Changelog

## 2026-12-11 (d): outreach list: unclear statuses in, shared Yes / No / Contacted (waiting to be switched on)
- Owner's answers to the first sample lists: "Pending" and "Never" are NOT left out (they are exactly the unclear ones): they are now in the group "partners without recent contact" with the action "Status unclear: check it first, then contact". The rest of the assumptions stays. A "yes" to the monthly Salesforce export by hand.
- **Shared private storage** (stage 2): Worker `/api/outreach` (KV, behind Access, ids and decisions only), `assets/outreach-marks.js` uses it when it answers (page note: "saved for everyone" or "only in this browser"). Decisions on sample lists are marked with "s": a trial only. `pipeline/outreach/pull_decisions.py` + a step in `outreach.yml` read the "No" decisions from Cloudflare KV so that the monthly list never proposes them again (needs three GitHub secrets; without them the list is still made). Switching on: docs/OUTREACH_PLAN.md ("Switching on").

## 2026-12-11 (c): monthly outreach list (60 partners per month), sample lists, owner's request
- The families of outlets (PBS & co.) are live in `main` (PR #93, owner's "ja, in main").
- **New `pipeline/outreach/build.py` + `config/outreach.yaml`**: every month 60 partners that are not partners yet (30 media, 20 organisations & NGOs, 10 other partners) + 20 reserve, drawn at random (seeded with the month) from the best fits. Four groups with shares: leads 50 %, former partners (reactivate) 25 %, partners without recent contact 25 %, new (not in Salesforce) only fills what is short. Fit = size + UN fit (SDG topics, UN profile, ECOSOC status, SDG Media Compact) + Salesforce stage + contact way. Rules: no "Current", "Pending", "Never", "Unqualified", "Converted"; no state-controlled media, no dead websites, a way to contact required, e-mail opt-outs respected; at most 4 per country, 40 % per region, one per family; recently contacted partners and earlier proposals (12 months) are left out. Output `site/data/outreach/<YYYY-MM>.json` (frozen snapshot) + `index.json`. Sample lists made: January and February 2027 (marked as sample; the real list of a month replaces its sample).
- **New page `site/outreach.html` "Monthly outreach list"** (last item of the sub-menu): cards with group, fit, why, what to do, contact persons; buttons Yes / No (never again; the next reserve moves up) / Mark as contacted; filters; download CSV and Excel for Salesforce. Yes / No / Contacted are kept in this browser for now.
- **Marks on the cards** of media, NGOs, other partners and "Search all pages": "Proposed Jan 2027", "Contacted ...", "Not for outreach (No)" (`assets/outreach-marks.js`).
- **New workflow `.github/workflows/outreach.yml`**: makes the list on the 1st of every month by itself (and by hand), fails (mail) when fewer than 60 partners are found.
- Plan, owner's answers, numbers and what is still open: `docs/OUTREACH_PLAN.md`.

## 2026-12-11 (b): families of outlets (PBS + PBS Kids Pacific / Mountain / Eastern ...), owner's request
- **New `pipeline/build/groups.py`** (called by `site_data.py`, so it runs in every automatic update; settings `config/groups.yaml`, report `reports/groups.md`): finds outlets that belong together, always inside ONE country: (1) same website whose address brand the names carry (pbs.org -> "pbs"; platforms such as pluto.tv, zeno.fm are excluded), (2) same first two meaningful words (PBS Kids ..., Sky News ..., Al Jazeera ...), a single-word outlet (PBS) joins when it is the only one, (3) hand-made lines (`manual`: PBS member stations KCET/KPBS/KAET ..., RTVE, Radio Algérie, RTVS, Prasar Bharati). Two web-address families with different brands are never joined by a shared name, identical names ("The Times" x10) are no family, two names alone are too thin unless they share a website. Result: 2,033 families with 8,180 of 69,937 media (media only; NGOs later).
- Data: outlet field `gp` (family key, e.g. `pbs-usa`), `config.json` `groups` (key -> name).
- Page (media): every outlet keeps its own card, region and filters. New line "Part of the PBS family · N more" (fold-out list with "in your results / not in your results"), button "Show the whole family" (link `#grp=pbs-usa`, shows all members, the boxes ticked by default do not hide them, chip "Family: PBS"), and "In Salesforce via the family: PBS – Former partner" on members that are not in Salesforce themselves. The name search also finds an outlet by its family name (search "PBS" finds KCET, KAET ...).
- Not built (offered): switch "One card per organisation".

## 2026-12-11: duplicate review by the owner (yes / no page) applied
- The owner answered 76 of the 164 possible duplicates on a private yes / no page (an artifact, not part of the site): 37 "yes" (same organisation as one chosen public entry), 37 "no" (none of them), 2 "unsure".
- New `config/salesforce_duplicate_decisions.csv` (sf_id, public_id, decision, names). `pipeline/salesforce/dedupe.py` applies it on every run: "yes" = merge into that public entry (names need not look alike), "no" = never listed again, unsure / unanswered = stay in `reports/salesforce_possible_duplicates.md` (now 90 left).
- Several Salesforce accounts on ONE public entry (e.g. Joy News + My Joy Online + Joy FM): the better status wins (Current > Lead > Pending > Former > Lost > Potential > Never), names joined with " / ", contact persons / activities / services / languages combined (`combine_status`, `combine_details`).
- Idea raised by the owner (not built yet): station families with regional feeds (PBS Kids Pacific / Mountain / Eastern) should stay findable under one name; see docs/STATUS.md "Groups".

## 2026-12-10 (b): filters as specific as possible (owner's request after the filter audit)
- **"All chosen" is the default** for every group where a partner can have several values: languages, channels, formats ("I have ..."), social platforms, networks, NGO type of work, NGO UN status, and topics / audiences / UN profiles (box "Must match ALL ..." ticked by default). A switch under each group (shown when 2+ are chosen) changes it back to "any of them"; the link keeps the choice (`any=`).
- **Scope**: media with no evidence and only a radio channel are now an estimate "local" (`config/rules.yaml` `scope.estimate.channel_scope`; also for Salesforce-only media). The scope filter and others have a fold-out "What counts here?" with from-to boundaries (`config/filter_help.yaml`, `scope_boundaries`); descriptions for channel, format, ownership, audience and UN profile were added there too.
- **UN profile from Salesforce facts** (strict, evidence only; `config/salesforce_categories.yaml` `un_profile`): "Existing UN relationship" = status Current, valid agreement letter or UN products in use; "Open to partner content" = uses UN products.
- **Cards**: line "Fits your search" with one mark per chosen filter (topics with strength); small grey line with "Website last checked" (new field `wc`), the Salesforce export date, and the history of this browser.
- **Last searches** bar under "Start from a UN mail or text" on all three pages (10 recent + pinned, rename, remove; stored in this browser only, `assets/history.js`). Per partner: "Shown before in ...", "Exported on ...", "Mail draft opened on ...". The Other partners page now keeps its filters in the address.
- **New page "Search all pages"** (`all.html`): one name search over media, NGOs and other partners with the filters all three share (Salesforce category, agreement, region / country, language).
- **Duplicates**: `pipeline/salesforce/dedupe.py` merges Salesforce-only entries into a public entry only when website domain, country and name all agree; the rest is listed in `reports/salesforce_possible_duplicates.md`. Runs at the end of `build.py` and in the enrich workflow.

## 2026-12-10: category explanation + finer contact bands
- Under the Salesforce filter (all three pages) there is a collapsible "What do the categories mean?" (text from `config/salesforce_categories.yaml`).
- "Contacted earlier" is split into "Contacted 5-10 years ago" and "Contacted over 10 years ago" (bands with `contact_within_years` in the config).

## 2026-12-09 (c): Salesforce categories + filter group "Salesforce" at the top
- One category per Salesforce partner, calculated in the browser with today's date: Active partner, Current (not verified), Agreement expired, Contacted in the last 5 years, Contacted earlier, Former partner, Lead, Potential / never contacted, Not in Salesforce. Rules and thresholds (2 / 5 years) in `config/salesforce_categories.yaml` (copied to `site/data/sf-categories.json` by `build.py`; logic in `site/assets/partners.js`).
- New filter group "Salesforce" at the very top of Search media, Organisations & NGOs and Other partners: "In Salesforce" (all), the categories (several = any of them), Agreement signed, UN product used (media / NGO). Shareable link keeps the choice (`#sfc=`). The old group "Salesforce status" on Other partners is replaced by the categories.
- The badge on every card (also on UN Video releases) now shows the category, colour from the config; tooltip shows status, last contact, agreement. Export column "Salesforce" = category + original status.

## 2026-12-09 (b): full Salesforce data export taken over
- Source: the complete Salesforce export (owner's ZIP). `pipeline/salesforce/export.py` reads accounts, contacts, tasks, opportunities and open leads; `build.py --export=<folder>` writes `site/data/sf-details.json` (public, owner's decision 09.12.2026: contact persons and history are public in the repository).
- Per entry: website, phone, city, generic e-mail, account types, UN products used + delivery, languages, social links, audience, agreement letter (signed / expires), last contact, latest deal, contact persons (name, title, e-mail, phone; opt-outs get no e-mail, Do-Not-Call gets no phone, former / inactive marked). Free-text notes are NOT taken over.
- 506 open leads that are not an account yet are new entries with status "Lead: <status>". Salesforce `Status__c` of the export replaces the old status. 848 websites from Salesforce are trusted seeds for enrichment (`src: "sf"`).
- Pages: card block "From Salesforce" (media, NGOs, Other partners), chip "Agreement signed", select "UN product used" (media + NGO pages).

## 2026-12-09: first full run of all areas
- Other partners now has 619 potential partners (225 airlines, 114 universities, 98 permanent missions, 54 rail, 51 telecom / cable TV, 19 hotels, 18 libraries / museums, 16 bus, 10 streaming, 6 in-flight entertainment, 5 cruise, 3 outdoor). Airports and UN Information Centres found nothing in Wikidata (labels did not match): airport labels widened, UNIC dropped. Same name twice in one area is now kept once.

## 2026-12-08 (j): more areas, all permanent missions, everything runs by itself
- `config/other_partners.yaml` has a list `classes`: every area found in Wikidata by class name is one line there (hotel chains, railway, airport operators, cruise lines, bus companies, telecom / cable TV operators, national libraries / museums, UN Information Centres). A new area = one block there + one line in `config/salesforce_areas.yaml`.
- A permanent mission is added for every UN member state that has none in Salesforce yet (no website check; source = the member-state list).
- `other-partners.yml` and `salesforce-enrich.yml` now also run on `main` and every 2 months by themselves: the result is committed to `main` and goes live without anyone.

## 2026-12-08 (i): hotel chains and railway companies on "Other partners"
- New areas **Hotel chain** and **Railway company**. Sources: Wikidata (hotel chains / railway companies with website, not dissolved, at least 10 / 8 language editions; the 2 best known per country; `config/other_partners.yaml`) plus 16 hotel and 22 rail names in the curated list. Because there is only one source, the website must also name the organisation.

## 2026-12-08 (h): new potential partners on "Other partners" (airlines, universities, platforms)
- New workflow `.github/workflows/other-partners.yml` (also every 2 months by itself) with `pipeline/other/fetch.py` + `make_new.py` and settings in `config/other_partners.yaml`. Sources: OpenFlights + Wikidata (airlines: both must agree on the IATA code, website, not dissolved), Wikidata + Hipo university list (universities: >= 8,000 students, the biggest 3 per country), a short curated list (in-flight entertainment, streaming / podcast platforms, outdoor networks). Every entry needs a working website; anything already in Salesforce or in the media / NGO lists is left out. Result: `site/data/partners-new.json`.
- Page "Other partners": new cards (badge "New potential partner" with source and check date), website, e-mail, contact page, button "Send mail" (new template `other` in `config/email_templates.yaml`), filter buttons "In Salesforce" / "New potential partner". New areas: In-flight entertainment, Streaming / audio / podcast, Public screens / outdoor / transport.

## 2026-12-08 (g): Salesforce partners rank a bit higher in the UN Video suggestions
- Only partners that already fit the video are listed; Salesforce partners get a bonus (`config/releases.yaml` `salesforce_partner: 2`) so they come earlier. The bonus never lets a poor fit in.

## 2026-12-08 (f): Salesforce-only entries in the UN Video suggestions
- `releases-match.js` also loads the Salesforce-only entries (media and NGO) so they can be suggested like all others; every Salesforce partner in a list carries the badge "In Salesforce · status". (Reminder 12 in CLAUDE.md is done.)

## 2026-12-08 (e): menu order
- "Other partners" now comes before "New & upcoming UN Video releases" in the menu of all media pages.

## 2026-12-08 (d): Salesforce data is public, no passphrase any more
- Owner: Salesforce no longer needs privacy. The encrypted files are now plain JSON (`site/data/partners*.json`), the password box and the Lock button are gone, the Salesforce lists load by themselves on all pages (also "Other partners" and the UN Video releases). The button "In Salesforce" in "Member of" stays (NGO page: group "Salesforce").
- Scripts (`build.py`, `enrich.py`, `seeds.py`) and the workflow `salesforce-enrich.yml` work without the passphrase; the secrets `SF_PASSPHRASE` / `BRAVE_API_KEY` are no longer needed (can be deleted).
- Note: the repository is public, so the account names are now readable by anyone on GitHub.

## 2026-12-08 (c): three pages for Salesforce accounts: Media, NGOs, Other partners
- Every Salesforce account (not Duplicate / Administrative) is sorted by `config/salesforce_areas.yaml` (Salesforce type first, then rules on the name): media -> page "Search media", NGO -> "Organisations & NGOs", the rest -> new page **Other partners** (`site/other.html`, `assets/other.js`, `other.css`) with the areas UN office, Permanent mission, UN internal, University, Airline, Distributor, Private sector, Government, Unsorted.
- Country is also read from the name where Salesforce has none (e.g. "Eswatini Mission"). Media / NGO without any country go to Other partners / Unsorted (note on the card).
- Other partners filters: button In Salesforce, area, Salesforce status, region, country, language (estimate = official language(s) of the country), name search. All data encrypted (`partners-other.enc.json`).
- Link "Other partners" in the menu of all media pages; the Salesforce row on the media/NGO pages links to it.
- `build.py` can now start from `private/salesforce_match.json` (no new report needed).

## 2026-12-08 (b): button "In Salesforce" + badge on the UN Video releases page
- Media page: button **In Salesforce** (with number) at the top of "Member of"; NGO page: new group "Salesforce" with the same button. Both only show after the Salesforce list is unlocked; same filter as the select "Salesforce" (kept in sync).
- Page "UN Video releases": every suggested media outlet / NGO that is in Salesforce gets the badge "In Salesforce · status"; Excel / PDF / Word export of a video has the Salesforce column. (`releases.html` now loads `partners.js`; the passphrase saved on the other pages is reused.)
- Not yet: entries that exist only in Salesforce are not part of the video suggestions (they are not in the public list the matching reads).

## 2026-12-08: Salesforce entries, better website search (step S2c)
- PR #75 merged to `main` (Salesforce partners live; first enrichment run: 150 websites, 72 topics, 40 e-mails of 1,844).
- `pipeline/salesforce/enrich.py` has two new steps: (0) exact same name + country in Radio Browser / iptv-org (one website only), (1b) web search via the Brave Search API (free plan, repository secret `BRAVE_API_KEY`; skipped without the key).
  A search result is accepted only when the website itself confirms the entry (all distinctive words of the name on the page + the country); directories, social networks, Wikipedia and app stores are never accepted. Offline tests: wrong sites are rejected.
  Entries without a website from an older run are tried again (`v` < 2).

## 2026-12-07 (night): Salesforce step S2b = all statuses + enrichment run
- All Salesforce statuses except Duplicate / Administrative are added now: 1,844 entries in total (was 1,016 Current only). 611 accounts are listed as "not added / unsure" in the owner's Excel (not media, no country, status Duplicate / Administrative ...), to be looked at later.
- New workflow `.github/workflows/salesforce-enrich.yml` + `pipeline/salesforce/enrich.py`: for every Salesforce-only entry it searches Wikidata (name + country must fit), then reads the website with the same
  website check as for all outlets (e-mail, contact page, social media, page language, last article) and the same topic keywords. Result: `site/data/partners-enrich.enc.json` (encrypted, merged in the browser).
  Needs the repository secret `SF_PASSPHRASE`. The log is public, so only counts are printed. Tested here with simulated answers only (Wikidata is blocked in the cloud session); the first real run will show the real hit rate.
- Cards: topic reasons may be plain text (not only table codes); languages carry "(estimate ...)" until a real language is found.

## 2026-12-07 (later): Salesforce step S2a = decisions, entries only in Salesforce, export column
- The 67 "check" cases decided by the owner (`config/salesforce_decisions.csv`, ids only): 42 yes (the name as written in Salesforce replaces the public name on the card), 25 no.
- 1,016 Salesforce accounts with status **Current** that are not in the tool now appear as entries of their own (media page), encrypted in `site/data/partners-extra.enc.json`.
  What is known from the report only: name, country, region, type (channels guessed from type/name). Languages = official language(s) of the country, marked "(estimate)" on the card.
  No website, no topics yet (S2b: research in a GitHub Actions run, because Wikidata and the web are not reachable from the cloud session). 72 accounts fit no category (universities, airlines, distributors,
  organisations, no country): list given to the owner, not added. Other statuses (Former, Pending, Potential ...) follow later (`EXTRA_STATUSES` in `pipeline/salesforce/build.py`).
- Export (PDF / Excel / Word, media and NGO): new column **Salesforce** (status) directly after the name (empty when the list is locked).

## 2026-12-07: Salesforce partners on the cards (step S1)
- Owner's Salesforce report (2,905 accounts, status Current / Former / Pending / Potential / Lost / Duplicate) matched against the media and NGO lists by name + country
  (`pipeline/salesforce/build.py`): 179 same name, 161 probable (flagged), 67 "check" (only in an Excel for the owner to decide), 2,498 not in the tool.
- The report is confidential and the repository is public, so the flags are stored **encrypted** (`site/data/partners.enc.json`, AES-256-GCM, PBKDF2).
  `site/assets/partners.js` asks for the passphrase once per browser. Without it nothing about Salesforce is visible. The passphrase and the Excel files are NOT in the repo.
- Badge "In Salesforce · <status>" on the cards (media and NGO page), selector "Salesforce" above the results (all / only Salesforce partners / only current / not in Salesforce),
  Salesforce partners listed first among equal matches in "Best match". Shared links keep the choice (`sf=`).
- Next (S2): research and add the ~2,200 Salesforce accounts that are not in the tool, prepared like the other entries; list of those that fit no category.

## 2026-12-04 (evening): UN Video releases, step R2 = partner recommendations + export
- Layout: **Released** and **Coming soon** now stand side by side (one column on small screens); cards are much slimmer
  (description 2 lines, one line of facts, three small boxes in a row: Media, NGOs, Export).
- While the partner lists load, the yellow "DGC Partner Pages" book of the media page is shown (with the progress).
- Every video gets up to **10 media and 10 NGOs** (`site/assets/releases-match.js`, settings `config/releases.yaml` `recommend`):
  country and topics are read from title + description with the rules of "Start from a UN mail or text"; ranking by topic
  strength, country (based in > reaches / active in > same UN sub-region), language (English + the subtitle languages of the
  mail; an outlet that cannot use any of them is left out), a little credit for mid-size outlets (not only the biggest),
  contact, verified, active, existing UN partner (NGOs). State-controlled media, non-news channels and dead websites are left out;
  one entry per website; at most 3 per country (6 from the country the video is about). Fewer than 10 is fine.
- Each card says "Partners chosen for: ..." (what was found in the text) and each partner why it fits. A partner that is
  suggested for several videos shows "Also suggested for: ...". Lists are computed in the browser each time, so they follow the
  data and the other videos.
- Tick boxes **Media / NGOs** at the top; **Export** per video as PDF, Excel or Word (same columns as the other pages; media and
  NGOs in one file; "Portrait export" box).
- Button "Also: outlets reporting on it right now (live)": up to 5 extra media that wrote about it in the last 7 days (GDELT,
  only search words are sent; same rules as stage 2 of "Start from a UN mail or text").
- Open: the export-row code is a copy of the one in `finder.js` (to be merged into one file later, see docs/BACKLOG.md); the
  quality of the lists depends on the topic data (some small outlets are classed as specialists).

## 2026-12-04: new page "UN Video releases" (step R1 of docs/RELEASES_PLAN.md)
- `site/releases.html`: second page under Media (line "Search media | New & upcoming UN Video releases" under the header).
  Two frames, **Released** and **Coming soon**; every video is a card (type, date, title, description, length, format,
  subtitle languages, publication links, contact). Date filter from-to (default: last 14 days), type buttons, "Remove" per video.
- Input: drop or choose files (.eml, .pdf, .txt, .html) or paste text. Reads the daily "UN VIDEO UPDATE" and the bi-weekly
  list "UPCOMING UN VIDEO RELEASES" (incl. "LOOKING AHEAD" = no date) by rules in the browser (`site/assets/releases-parse.js`,
  settings `config/releases.yaml` -> `site/data/releases.json` via `pipeline/build/releases.py`). PDFs are read with pdf.js
  (self-hosted in `site/assets/vendor/pdfjs-3.11.174/`, Apache-2.0).
- A video moves from Coming soon to Released when its date is reached. List entry and daily mail of the same video are
  matched by title/description words + date (+-7 days) and become one card (daily mail wins). A new list replaces the
  pending entries of the old one.
- Kept in the browser only (the mails are internal; the repository is public). Partner/NGO recommendations, export, mail
  drafts and automatic forwarding follow in R2-R4 (the cards show closed "Partners" / "NGOs" boxes as placeholders).
- Tested with the 5 UN Video PDFs, the list, an HTML .eml and pasted text.

## 2026-12-01: websites that only block our check are no longer shown as "did not answer"
- Owner's problem: outlets were shown as inactive or "did not answer" although they publish. Cause (found with the
  GDELT test, see docs/STATUS.md): every failed website check counted as "did not answer". Of 15,647 failed checks
  only 5,454 were really dead addresses; 6,042 were sites that answered and refused our automatic visit (HTTP 403 /
  429, certificate or server errors).
- Now three cases (`config/rules.yaml` automation `dead_errors`, `blocked_errors`; code `pipeline/shared/website_problem.py`):
  "the web address no longer answers: the website may be closed" (dead), "the website blocks our automatic check: it
  exists, but we could not read it" (blocked), "our last automatic check could not read the website" (everything else).
- "(no recent article found)" now says "(no recent article date found on the website: this does not mean it is
  inactive)"; the export note says "No recent article date found".
- The box "Hide outlets whose website did not answer" is now "... whose website address no longer exists" and hides only
  the dead addresses. (The automatic rule "hidden after 3 dead checks" is unchanged: it already counted only dead addresses.)

## 2026-11-30 (evening): "Start from a UN mail or text" - stage 2: who reported on it recently
- After reading a text, the box offers the button "Check the news of the last 7 days". It asks the open news
  database GDELT (free, no key) for articles that contain the country and the strongest topic words found in
  the text, matches the article addresses with the websites of the outlets / organisations in the tool, and
  marks the matches on the cards ("Reported in the last 7 days: <headline>"). They are listed first; a box
  "Show only ... that reported" shows only them.
- Only the search words go to GDELT (shown before the click), from the visitor's browser; the text of the mail is
  not sent. If GDELT is busy (it allows one request per 5 seconds) the page says so and asks to try again.
- Honest limits (test 30.11.2026, `.github/workflows/probe-gdelt.yml`): an answer takes 10-15 seconds; per search
  10-250 articles, mostly English and large or syndication sites; a missing mark does not mean an outlet is silent.
- Works on both pages; nothing to maintain in the automatic update.

## 2026-11-30: Middle East filter
- Region menu (media and NGO page): new entry "Middle East" under Asia. Countries in `config/regions_extra.yaml`; country menu follows. Media: 1,644 outlets match. NGOs: based in or active there.

## 2026-11-24 (night): "Mini" split, size filter for NGOs
- Media: "Mini" is split in two. Mini (10,907): one source, nothing verified, but a website address is known
  (can be looked up by hand). Micro (5,456): only a name, no website, no contact. (All "Mini" outlets had no
  verified website or contact: the score gives points for exactly those.)
- NGO page: new filter "How big / well-known is it?" with the same five buttons, shown on the card ("Size") and as
  a new export column. An estimate from UN status (ECOSOC general = well-known), Wikipedia articles, countries of
  activity, number of sources and whether a website / e-mail is known. Rules: `config/ngo.yaml` `size_tier`.
  (Well-known 1,337, Mid-size 2,864, Small 9,185, Mini 1,667, Micro 3,552.)

## 2026-11-30: "Start from a UN mail or text" tuned with 11 more real texts
- **Bug fixed:** 16 topics (e.g. Technology, Children & youth, Sports, Elections, Agriculture, Culture) were never
  recognised in a pasted text, because their words are stored differently in `config/topic_keywords.yaml`.
- Plural forms are found ("justice systems" = "justice system"); a headline that wraps onto a second short line
  is read as one headline; "Al" typed instead of "AI" is repaired (`text_fixes`).
- A country that is only found through a place where the UN meets (Nairobi, Vienna, Geneva ...) is left out
  (`weak_places`): "experts met in Nairobi" is not a Kenya story. "United Nations" and "British Medical Journal"
  are ignored (they gave "partnerships" and "United Kingdom").
- A topic now needs 2 different words (or 1 in the headline); the best topic is always kept. A topic whose
  words are all used by a better topic is dropped ("returnees" no longer adds "Diaspora" to "Migration").
- New words: AI, housing, widows, displacement camp/site.

## 2026-11-24 (evening)
- "Reach & size" moved directly under "Organisation type" on both pages (owner); it is open when the page is first opened.

## 2026-11-24 (later): owner's feedback on "Reach & size"
- New fourth level "Mini" in "How well-known is it?" (one source and nothing else known, score below 2;
  about 16,000 outlets); "Small" is now the band above it. `config/rules.yaml` `size_tier.mini_score`.
- Scope estimate from Wikipedia now follows the languages: an article in 3 or more of the 7 world-language
  Wikipedias (English, French, Spanish, Arabic, Russian, Chinese, Portuguese) = International; articles only
  in other languages (e.g. three Indian languages) = National. Estimated scope "International" 275 -> 1,064.
  (`config/rules.yaml` `scope.estimate.international_min_world_wikipedias`.)

## 2026-11-24: "Reach & size" filter (owner's colleagues wanted to find outlets that are not yet well-known)
- New block "Reach & size", first in the filter list on both pages. Level 1: "In one country" / "Several
  countries / worldwide" (a button selects all its values); level 2: Local, Province / state (new), National,
  Several countries, International, and an "Unknown" button (replaces the "also show outlets without scope
  information" box). The scope buttons moved here out of "Region / Country".
- Media: new filter "How well-known is it?" (Well-known / Mid-size / Small / lesser-known). An estimate from
  the best-known ranking (Wikipedia versions, sources, working website, recent articles, social media), not an
  audience figure. Thresholds: `config/rules.yaml` `size_tier`. Shown on the card ("Size") and as a new
  Excel/PDF/Word column "Size" next to "Scope" (media only).
- Fewer outlets with unknown scope (36 % -> about 29 %): Radio Browser tags ("community radio", "local" ...),
  Wikidata operating area "worldwide", and clearly marked estimates ("Estimate: ..." on the card and
  "(estimate)" in the export): words in the name (9 UN languages) or a Wikipedia article in 3+ languages
  (= not a local outlet). Rules: `config/rules.yaml` `scope`.
- iptv-org broadcast areas: a province / state is now "Province / state", a city stays "Local".
- NGOs: Scope uses the same filter; for NGOs without an ECOSOC value: IATI organisation type, number of
  countries of activity (5+ = international), a word in the name, ECOSOC general status
  (`config/ngo.yaml` `scope_estimate`). Marked as estimate.



## 2026-11-24
- Page "Organisations & NGOs": box **"Include other ECOSOC organisation types"** (off by default) and new
  organisation types: Association, Indigenous peoples' organisation, Disability organisation (Foundation existed).
  Organisations that ECOSOC lists only as one of these types are shown only with the box ticked; when another
  list (UN Geneva, Global Compact) calls them an NGO they are always shown, with their exact type.
- The data of the 1,727 organisations of these types (country, website, fields of activity) follows when the
  ECOSOC database is back from maintenance (down since 17.11.2026), at the latest with the automatic update.
## 2026-11-17
- Contact search: contact pages on the same site (e.g. help.nytimes.com) count, the usual contact addresses
  (/contact, /contact-us ...) are tried, and the contact page is read for organisation e-mail addresses.
  6,865 new contact pages; outlets with an e-mail address 6,003 -> 10,114. Top 10 per country without any
  contact: 862 -> 669. Part of every automatic website check from now on.
- The e-mail address on a card opens the "Send mail" pop-up (a plain link gave an empty mail).
## 2026-11-16 (evening): "Start from a UN mail or text" - stage 1
- New box above the results on both pages (Media, Organisations & NGOs): paste the text of a UN mail
  (e.g. a UN VIDEO UPDATE), a press release or a story and press "Suggest partners". The tool reads
  country, topics, format and language from the text and switches on the normal filters. Every find is
  shown as a button that can be switched off again; "Why these suggestions?" lists the words it found.
- No AI service and nothing is sent anywhere: the text is compared in the browser with the country names,
  the topic keyword lists and a few rules (`config/dropin.yaml`).
- Media: all outlets of the country that can use the format, those that work on the topic first.
  NGOs: only organisations that work on the topic. The link "Show matching organisations & NGOs for this
  text" carries the text to the other page.
- The language (e.g. "English subtitles") is shown but not switched on by itself.
- Not yet: "is reporting on this right now" (stage 2, needs a test of the open news database GDELT).

## 2026-11-16: first automatic update checked, two corrections
- The first run of "Automatic update" (started by hand on 14.11.) went through in 5 hours and published on
  its own: all sources fetched again, 17,271 websites visited in about 1 hour, 285 new outlets (marked
  "new"), safety brake passed.
- Correction 1: an outlet that only "disappeared" because it was merged into another entry (e.g. "Welt" ->
  "Die Welt") is no longer kept as "not found in the sources" - that made duplicates.
- Correction 2: a website counts as "dead again" only when the checks are at least 30 days apart. The run
  came 5 days after the first website check and would have counted two failures within one week.
## 2026-11-16
- **Send mail**: every card with an e-mail address has a button "Send mail" (otherwise "Open contact page").
  It opens a preview with a ready-made mail (one for media, one for organisations); everything to fill in is
  highlighted yellow. Buttons open the Outlook app, Outlook on the web or Gmail; the text with the yellow marks
  is copied at the same time. The export now lists both the e-mail and the contact page.

## 2026-11-14 (night)
- "More": every box has a short explanation under it (what it does, and what you lose when you tick it).
- Fixed: a filter chosen in a folded group was missing in the "Active filters" line.

## 2026-11-14 (evening): the automatic update is built
- New workflow **"Automatic update"** (`.github/workflows/update.yml`): every 2 months (3rd of January, March,
  May, July, September, November) it downloads all sources again, visits the websites again, rebuilds the
  data and publishes it - without anybody doing anything, free of charge (public repository, open data only).
- **Safety brake:** nothing is published when more than 10 % of the outlets or organisations (or 25 % of one
  large source) disappeared at once.
- **If it fails:** an issue "Automatic update failed" is opened (GitHub e-mails the owner); the website stays as it was.
- An outlet whose website no longer exists at 3 checks in a row is hidden and comes back when the website
  answers. Websites that only block robots (many large outlets) do not count.
- An outlet that is in no source any more stays for one update with a note and is removed at the second.
- In the months in between, a small "still alive" note is saved, because GitHub switches schedules off after
  60 days without changes.
- `bash pipeline/run.sh` runs the whole pipeline in one go.
- Honest limits: ECOSOC and the UN Global Compact often do not answer GitHub's computers (their last
  download is kept); the AI reading and hand corrections are not renewed automatically.

## 2026-11-14 (later): fewer, clearer filters and a measured quality check
- **Quality is measured now.** 200 outlets drawn at random were checked by hand once
  (config/quality_sample.csv); `reports/quality.md` is rewritten at every data run. Wrong topic assignments
  in that list: **17 % -> 5 %** (shown by default: 8 % -> 4 %). The price: about 1 in 10 right assignments
  of the check is no longer made.
- "Reports on it" (the weak matches; 36 % of them were wrong) only count when the new box "Also count weak
  matches" is ticked. They now need 2 different words (the same word in two headlines was enough before).
- Menu entries that are legal notices or widgets ("Non-Discrimination", "Modern Slavery Statement",
  "Older polls") and entries made of the outlet's own name ("planet" on "planet radio") are no sections.
- Websites that many outlets share (Pluto TV, zeno.fm, Facebook ...) no longer give topics.
- **Websites taken over by others** (betting, adult content: 400+ found by their title) get a warning, are
  not linked any more (card and export) and their texts are not used.
- Historic papers whose only website is a newspaper archive, academic journals and second entries of
  excluded outlets are no longer shown.
- **Duplicate buttons removed:** topic "Community & local" (= Scope "Local"), UN profile "Public service
  mandate" / "Fact-checking (IFCN)" / "Multilingual", box "Has social media", and on the media page the
  target audiences that were the same list as a topic. The values still show on the cards.
- **"Business & economy" merged into SDG 8** ("Decent work, business & economy", with its own sub-topic).
- "My material" and "Channel" are one group, "Format & channel". Media page: 13 -> 10 filter groups.
- Outlets whose website now belongs to someone else are hidden by default (new box under "More").
- Scheduled automation: see docs/STATUS.md (built next).

## 2026-11-14
- Organisations & NGOs: **"Existing UN partner" is narrower** (owner's decision): ECOSOC consultative status or
  accreditation at the UN in Geneva. Taking part in the UN Global Compact alone no longer counts
  (7,780 -> 5,633 organisations, 42 % -> 30 %). Global Compact participants keep their own button and note.

## 2026-11-13 (evening): full review of the filter, all findings corrected
Errors fixed
- "Reset filters" really resets (the page address kept the filters and restored them).
- The hint texts no longer say "never hides an outlet" while "Only show matches" is on by default.
- "General news (Specialist)" is gone: General news has no strength.
- "Only new" is hidden until the first automatic update (everything was "new").
- The numbers on the buttons follow the other filters (with Kenya chosen they show Kenya, not the world).
- "Report an error" on every card again (opens a pre-filled report on GitHub; no e-mail address needed).
- Phone: the switch "Media | Organisations & NGOs" is no longer cut off.
- Outlet ids are stable now: at every data run about 19 outlets used to get a new id (two entries with
  the same source key swapped ids), which could empty export lists and break hand corrections.

Better matches
- "Specialist" is stricter: one word in a long description or on the About page is not enough any more
  (2 different words, or the name, or a short definition, or a source). Specialist matches: 56,670 -> 41,524;
  outlets that were "Specialist" in 4 or more topics: 1,074 -> 91; "Life below water" specialists: 28 -> 6.
- UN profile: "Solutions journalism" no longer from a menu entry "Good News" / "Solutions" (147 -> 40),
  "Development journalism" not from a menu entry "Development" (115 -> 34), "Open to partner content" not
  from "syndication / republish" (that means the outlet gives content away; 1,891 -> 1,444). The page says
  these are automatic hints to be checked.
- New box **"Only news media"** (ticked by default): 6,564 pure sports, music, children's and religious
  channels are hidden unless the box is unticked.
- **"Hide state-controlled media" is ticked by default** (1,261 outlets, e.g. RT, CCTV).
- 79 government websites and NGOs are no longer in the media list (reports/not_media.md).
- "Top 10 / Top 50": news media before special-interest outlets (France Football, Charlie Hebdo, Cartoon
  Network), points for a working website, recent articles, social media and contact (so outlets with the
  same Wikipedia value are no longer in random order), and the top 10 are counted among the outlets that
  fit the other filters (hiding state media no longer leaves "top 4").
- "My material": Video = TV or an account on YouTube / TikTok / Instagram / Facebook (was: any website;
  64,388 -> 38,810 outlets). Photo and Graphic: print, website, Instagram / Facebook / X.
- New box "Must match ALL chosen topics".
- Scope: CNN (USA + Canada) and Bild (Germany + Switzerland) are national, not regional (regional: 788 -> 466).
- Names: "ARD" was shown in Arabic letters; names in a script the outlet does not use are replaced by the
  Latin name. The New Humanitarian is in Switzerland, not Kenya.
- Organisations & NGOs: "Specialist" only when the name or 2 clear words in the organisation's own text
  say so (19,370 -> 9,832); organisations that ticked 10 or more fields count as "Reports on it" for them.

Easier to use
- Filter groups fold in and out; the heading shows how many choices are active.
- "Active filters" above the results, each removable with one click.
- Short cards (about half the height) with "Details and reasons": every topic, audience and UN profile with
  the reason in plain text (was only visible when hovering with a mouse).
- Search by name, several countries at once, "Copy link" button.

## 2026-11-13
- **UN Global Compact** on the page, now called "Organisations & NGOs": 2,300 participants that are NGOs,
  foundations, universities, cities, labour organisations or business associations (no companies), merged with
  the ECOSOC NGOs (179 are in both). "Non-communicating" participants stay in with a note.
- New filters: organisation type (show only NGOs, or universities, foundations ...), "Only existing UN partners"
  (ECOSOC status, Global Compact or UN Geneva; explained on the page) with a badge on the card, and "Must have
  all chosen statuses" (e.g. ECOSOC and Global Compact together).

## 2026-11-12
- NGO page filled with the ECOSOC "Activities" tab (11,828 profiles): topics from the NGOs' own fields of
  activity (71 % of NGOs have a topic now, was 43 %), countries of activity (2,299 NGOs), geographic scope
  (7,347 NGOs) and the NGOs' own description (mission statement).
- **NGOs have their own page.** Switch "Media | NGOs" at the top right. Same layout and export as the media
  page, with NGO filters: based in or active in a country, geographic scope, UN status, hide NGOs only
  registered in ECOSOC, type of work, topics, target audience. NGO cards show the NGO's own description.
- NGOs: all ECOSOC NGOs read (12,838 organisations, 12,845 profile pages: country, website, e-mail,
  languages). 16,536 NGOs in the tool now, 5,336 of them with ECOSOC consultative status.

## 2026-11-11
- NGOs: quality check. Schools, hospitals, clubs, museums and monasteries are no longer counted as NGOs;
  service clubs (Rotary, Lions, Zonta, Kiwanis) and all NGOs accredited by the UN stay in; the Federation for
  American Immigration Reform is hidden (right-wing, checked by hand); duplicates such as "Caritas
  Internationalis" / "Caritas Internationalis (International Confederation …)" merged. 6,961 NGOs shown,
  1,200+ with ECOSOC consultative status.
- ECOSOC download asks the UN server more slowly and stops early when the server does not answer.

## 2026-11-10
- AI reading (in the chat, no paid API) for the top 50 outlets of DR Congo, USA, Brazil, Argentina, Canada,
  Spain, Germany, Mexico, France, China, India, Australia, the UK, Russia, Italy, Japan, Colombia, Indonesia, Nigeria, Poland, Ukraine, Chile, Greece, South Africa, Romania, Turkey, Norway, Finland, Sweden, Switzerland, the Netherlands, Peru, Belgium, Bangladesh, Venezuela, South Korea, Hungary, Dominican Republic, Austria, Portugal, Kenya, Uruguay, Ghana, Pakistan, Vietnam, Bolivia, Czechia, Bulgaria, the Philippines, Ecuador, Denmark, Kuwait, Thailand, Serbia, Israel, Iran, Uganda, Albania and Algeria (3,000 outlets): topics, target audience, UN profile, owner.
- Far-right media hidden also by reading the Wikipedia text (29 more, e.g. Junge Freiheit); right-wing
  populist and partisan right-wing media hidden as well (owner: "alles raus was rechts ist"), e.g. Fox News,
  GB News, Aaj Tak, Die Weltwoche; 143 in total, each with its reason in reports/excluded_far_right.md.
- 7 outlets moved to their real country (UPI, Fox News Radio, Univision, Mexicanal, Gamereactor, Azteca
  Guatemala, i24NEWS).
- Entries that are not media (platforms, official gazettes) or no longer published are hidden.

## 2026-11-09 (evening)
- **All topic buttons work.** Hidden keyword lists per topic (`config/topic_keywords.yaml`, 9 UN News
  languages) compared with outlet names, Wikidata descriptions, Wikipedia introductions and the
  outlets' own websites (menu sections, About page, headlines). Three strengths: main focus, own
  section, covers it. Sub-topics (based on the SDG targets, in plain language) open under a chosen
  topic and can be unticked to be more specific.
- Website check (top 100 per country): also public organisation e-mail addresses and social media links.
- New topic "Older persons & ageing"; export column "Target audience".

## 2026-11-09
- **Target audience** (new filter section, soft like topics): women, youth & students, children, older
  persons, rural communities & farmers, local communities, persons with disabilities, indigenous peoples,
  minority-language speakers, ethnic & minority communities, diaspora & migrants, LGBTQ+, religious
  communities, business & professionals, policy makers. Replaces the UN profiles "Youth audience" and
  "Reaches underserved audiences".
- "Existing UN relationship" is now the first value of "Member of".

## 2026-11-06 (evening): step 4d topics + UN profile
- **Topics** (several per outlet) from the sources' own categories, tags and subjects
  (mapping tables in `config/sources/iptv_org.yaml`, `radio_browser.yaml`, `wikidata.yaml`),
  network lists (fact-checkers), organisation type / scope, and clear words in the outlet's name
  (`config/rules.yaml`). No evidence = "General news". Every topic shows its reason as a tooltip.
- **UN profile** from SDG Media Compact, IFCN, organisation type, iptv-org / Radio Browser /
  Wikidata, minority languages (`config/official_languages.csv`, from Unicode CLDR) and 2+ languages.
- **IFCN signatories** are now read (from the list's own data address): 183 fact-checkers;
  new filter value "IFCN" under "Member of".
- Website: topic buttons work (with counts), "Matches: ..." shows topics and UN profiles,
  switch **"Only show topic and UN profile matches"** (default off), export lists the chosen topics.
- Report `reports/topics.md`: how many outlets have each topic / profile and why.
- `check_config.py` also checks the topic / UN profile names in the mapping tables.

## 2026-11-06
- **Export list (PDF, Excel, Word).** Tick "Export" on any result card, or "Add all N to export list"
  for every outlet matching the current filters. The list is kept when filters change, so several
  searches can be combined; every filter combination used is remembered and printed in the file.
  A bar at the bottom shows the list and offers PDF / Excel / Word (PDF and Word in landscape or
  portrait) and "Clear list". Files are built in the browser (`site/assets/finder-export.js`,
  libraries in `site/assets/vendor/`). Replaces the earlier CSV export.
- **"Also show worldwide broadcasters"**: reach by default only counts broadcasters with a service
  aimed at the chosen country (e.g. BBC Afrique for DR Congo); broadcasters listed only as
  "worldwide" are added with this box.
- Ownership: state-owned is no longer treated as state-controlled (France 24, TV5 Monde).
- Stable ids: an id is never given to two outlets.

## 2026-11-06 (earlier)
- Step 4c: scope, reach, international broadcasters, press freedom from the Atlas.
- Step 4b: ownership, "Member of" filter.
- Step 4a: organisation type.
- Website preview with the step 3 data.

## 2026-11-03 – 2026-11-05
- Steps 0–3: private repository and login, configuration, data sources, merging.

## 2026-12-04 (R3)
- Releases page: mail draft per video and partner (preview, .eml download, copy, ZIP of all); template in `config/releases_mail.yaml`.
- Releases page: the "Contact: name e-mail" line was removed from the video cards.

## 2026-12-04 (R4a)
- Releases page: videos can be kept in a private shared store (Cloudflare KV via the Worker) so colleagues see the same list; works in the browser alone until the store is switched on.
