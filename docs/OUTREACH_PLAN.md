# Monthly outreach list (plan, owner 11.12.2026)

Status: **stage 1 built 11.12.2026** (generator, sample lists, page, export, marks on the cards, monthly workflow). **Stage 2 built 11.12.2026, waiting to be switched on** (shared private storage for Yes / No / Contacted via Worker + KV; needs the KV namespace id and three GitHub secrets from the owner, see "Switching on"). Still open: the Salesforce upload template (the owner's attachment did not arrive).

## What the owner wants
Every month 60 partners that are not partners yet, drawn at random but with a good fit. A colleague splits them in Salesforce (20 for herself and two colleagues), checks and contacts them. The result must be a file the colleague can upload to Salesforce. Every month the proposed partners get a mark ("potential partner, proposed in month X, contacted in month Y"). Start with the leads, then it goes on. Everything must update and run by itself. A "No" removes a partner for good and shows on its card.

## Owner's answers (11.12.2026)
1. Lead statuses that count: Identified, Contacted, Confirmed Interest, Retired (if no response; only when the last contact is older than 6 months or unknown). Unqualified and Converted never.
2. Former partners to reactivate are in from the start (not only later).
3. The list draws from all three pages: 30 media, 20 organisations & NGOs, 10 other partners.
4. Fit also includes UN fit (SDG topics, UN profile, ECOSOC status, SDG Media Compact).
5. "No" is permanent and shows on the card of every page ("Not for outreach (No)").
6. The split into 3 x 20 is done in Salesforce: no colleague names, no owner column in the tool.
7. "Contacted" is set by the colleague with one click, later confirmed by the next Salesforce export.
8. The colleague uploads a file into Salesforce (template still to come).
9. No owner field in the file (see 6).
10. No automatic way to get Salesforce data: the export stays a manual step (about every month).
11. First real list: January 2027, made on the 1st. Sample lists now (Jan and Feb 2027).

## How the list is made (`pipeline/outreach/build.py`, settings `config/outreach.yaml`)
- Reads only public data (`site/data/*.json`). Writes `site/data/outreach/<YYYY-MM>.json` (snapshot: 60 + 20 reserve, with name, country, contact way, contact persons from Salesforce, why proposed, suggested action) and `index.json` (months + which partner was proposed when = the marks on the cards).
- **Who is a candidate:** not "Current". Four groups: *lead*, *former* (Former, Lost), *dormant* (Potential, no status, and the unclear ones Pending and Never = "check the status first", owner 11.12.2026; no contact in the last 12 months), *new* (not in Salesforce). Never: Current, Duplicate, Unqualified, Converted.
- **Mix:** per kind (30 / 20 / 10) 50 % leads, 25 % former, 25 % dormant; a group that has too few passes its places on (lead -> former -> dormant -> new). "New" only fills what the others cannot.
- **Hard rules** (same as the default boxes on the pages): no state-controlled media, no pure sports / music / children's / religious channels, no dead websites; for entries not in Salesforce also no "not established" and size at least "small". A way to contact is required (public e-mail or contact page, or a Salesforce contact person who is not a "former" contact and has not opted out). Someone contacted within the last 3 (leads) or 12 months is left out.
- **Fit** = size + UN fit + Salesforce stage + contact way; **draw** = weighted random without replacement, seeded with the month (same month = same list), weight = fit^2.
- **Diversity:** at most 4 per country, at most 40 % per UN M49 region, one per family of outlets (`gp`); caps are lifted only when there are not enough candidates (`rx` marks such entries).
- **Frozen:** a real list is never changed once it exists. A sample list (`"test": true`) of the same month is replaced by the real one. Earlier real lists exclude their partners for 12 months (`repropose_after_months`).
- Workflow `.github/workflows/outreach.yml`: cron on the 1st (04:17 UTC), commits the list to `main`; by hand with month / sample. Fails (GitHub mail) when fewer than 60 partners are found.

## Numbers (11.12.2026; all in Salesforce = 2,557 entries)
- Leads: 261 in total (Contacted 140, Confirmed Interest 77, Retired 30, Identified 6, Unqualified 7, Converted 1); 248 have a contact way. Former 473 (+ Lost 5). Potential / no status 590. Pending 26, Never 10 (left out).
- Last-contact dates exist for only about 1 in 7 partners: none of the leads has one, so "long ago" cannot be measured; no date counts as unknown (allowed).
- Not in Salesforce but with a contact way and not tiny: about 28,100 media and 7,200 NGOs. Other partners: 630 in Salesforce + 617 new potential ones.
- Pool for the January sample (after all hard rules): leads 325 (media 171, other 149, NGOs 5 only), former 262 (media 224, other 34, NGOs 4), dormant 499 (media 323, other 172, NGOs 4), new about 35,800. NGOs in Salesforce are few, so most of the 20 NGO places come from "new".
- At about 25-30 leads per month the leads last roughly a year (media faster than other partners); former partners about 1.5 years, dormant ones about 3 years.

## Page `site/outreach.html` ("Monthly outreach list", last item of the sub-menu)
Month selector (sample lists are marked), cards by kind with group, fit, what to do, why, contact way and persons; buttons **Yes**, **No** (never again), **Mark as contacted**; reserve and removed lists (a "No" moves the next reserve of the same kind up: calculated, nothing stored); filter All / Still to decide / Yes / Contacted; download **CSV** (UTF-8) and **Excel** for Salesforce (columns: Account Name, Type, Website, Country, Region, Languages, E-mail, Contact page, Contact persons, Salesforce status now, Last contact, Suggested action, Why proposed, Group, Fit, Outreach list, Outreach mark, Confirmed (Yes), Contacted in (month), Partner Finder ID); box "only Yes in the file".
Marks on the cards of Media, NGOs, Other partners and Search all pages (`assets/outreach-marks.js`): "Proposed Jan 2027" (from `index.json`, real lists only), "Contacted 14 Dec 2026", "Not for outreach (No)".

## Shared storage (stage 2, built 11.12.2026)
- Worker `worker/index.js`: `/api/outreach` (behind Cloudflare Access like `/api/releases`). GET = the state `{v, dec: {id: [yes|no, list month, day]}, con: {id: day}}` in the KV store (binding `OUTREACH`, else `RELEASES`: one namespace is enough, key `outreach:state`). POST `{ops: [...]}` changes single entries, so two colleagues do not overwrite each other. Ids and decisions only: no names, no e-mail addresses.
- Page and cards (`assets/outreach-marks.js`): use the Worker when it answers ("saved for everyone"), otherwise this browser only (shown on the page). Other tabs look again when they come back to the front (at most every 20 s).
- Decisions on a **sample list** carry the list month with an "s" (e.g. `2027-01s`): only a trial, shown as "No on a sample list (trial)", never binding; "Mark as contacted" works on real lists only.
- The monthly workflow runs `pipeline/outreach/pull_decisions.py` first: it reads `outreach:state` from Cloudflare KV with an API token into `work/outreach_state.json` (git-ignored; the log shows counts only) and `build.py` never proposes a partner with a binding "No" again. Without the secrets the list is still made (only `config/outreach_decisions.csv` counts); a wrong token stops the run with an error.
- Tested with a fake KV store: validation (bad id / bad decision refused), two separate browsers see the same decisions, sample-list "No" ignored by the generator, binding "No" excluded.

### Switching on (needs the owner, about 15 minutes, nothing costs money)
1. Cloudflare dashboard > Storage & databases > KV > Create a namespace (name e.g. `partner-finder`). Send the **namespace id** to Claude (not secret). Claude adds the line `kv_namespaces` with bindings `OUTREACH` and `RELEASES` (same id) to `wrangler.jsonc` and merges: from then on the outreach list AND the UN Video releases list are shared.
2. Cloudflare: My Profile > API Tokens > Create Token > custom: Account > **Workers KV Storage: Read**, your account only. Copy the token (shown once; never into the chat).
3. GitHub > repository > Settings > Secrets and variables > Actions > New repository secret, three times: `CLOUDFLARE_API_TOKEN` (the token), `CLOUDFLARE_ACCOUNT_ID` (dashboard > Workers & Pages, right column), `CLOUDFLARE_KV_NAMESPACE_ID` (the id from step 1).

## Still open
1. **Salesforce template.** The CSV / Excel uses our own column names. Waiting for an empty example of the file the colleague uploads (headers only; the owner's attachment of 11.12.2026 did not arrive). Existing accounts need their Salesforce record Id for an update; the public files do not keep it (the export reads it, `pipeline/salesforce/export.py`). Option: keep a private mapping, or match by name + website in the import.
2. **Marks inside Salesforce** ("potential partner, proposed 2027-01, contacted 2027-02") need two fields or a Campaign; to be decided with the colleague.
3. **Fresh Salesforce data** (owner 11.12.2026: ok): a new export by hand about monthly (statuses and last contacts age); recently contacted partners are left out.
4. **Assumptions** (owner 11.12.2026: all fine except Pending / Never, now included): "Lost" counts as former; universities and companies on the NGO page can be proposed; Other partners are weighted by area (`fit.area`: mission 2.0, UN office / university / streaming 1.5 ...; "UN internal" excluded); new ones only when the other groups run short (`buckets.share.new: 0`).
