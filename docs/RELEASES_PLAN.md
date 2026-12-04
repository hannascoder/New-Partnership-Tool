# Releases page: "New and upcoming UN Video releases" (plan, owner 04.12.2026)

Status: R1-R3 built 04.12.2026 (see CHANGELOG). R4 not built yet.

## Idea
A subpage of the media area (own page `site/releases.html`, linked from the Media page; NOT a third switch at the top).
Inside it, two tick boxes "Show media" / "Show NGOs". Two frames: **Released** (top) and **Coming soon** (bottom).
Every video is a card: type, date, title, description, length, format, subtitle languages, links, contact, and the
recommended partners (max 10 media + max 10 NGOs, collapsible), export, and a ready-made mail per partner.

## Inputs (all English, regular structure, read by rules, no AI)
1. **Daily "UN VIDEO UPDATE" mail** (one video per mail): type (NEWS / FEATURE / EXPLAINER), date, Contact, title,
   description, publication links (may be missing, e.g. Lebanon), technical details (version tags, subtitle languages,
   format Square / Vertical / Horizontal, length). Noise to skip: "Download the video", footer rules text.
   Printed-PDF noise: title repeated 3x in the text, "?" for "ff".
2. **Bi-weekly list "UPCOMING UN VIDEO RELEASES"**: per item title, description, `Contact: Name (email)`,
   `Release date: December 1/2, 2026` (take the first date). Section "LOOKING AHEAD" = bullets without a date (-> TBD).
   No type and no length in the list (type guessed from title words such as Explainer / 5 Facts / Message, else none).
   The e-mail address text of the contact link can be wrong in the mail: show the visible name, use the address that
   matches the name.
3. Input ways: paste text, drop `.eml`, `.txt` or PDF (PDF read in the browser with a self-hosted pdf.js).
   Later (last step, owner 04.12.2026): automatic forwarding (Outlook rule; owner can forward; Weg A = Gmail +
   Apps Script + Cloudflare Worker + private storage). The drop box stays as fallback.

## Rules decided by the owner
- Data is INTERNAL (the repository is public: never commit mails or lists; test only with files in the scratchpad).
  Later it may be released earlier on purpose to build momentum.
- Coming soon -> Released when the release date is reached (date wins). "TBD" items stay in Coming soon without date.
- A daily mail and a list entry are the same video when title words (rare words) + date window (+-7 days) fit;
  titles differ a lot (list: "Water Bankruptcy: What Is It?" vs mail: "Water Bankruptcy - How We're Draining Our Planet";
  "Big Ocean Makes Music for Everyone" vs "Breaking Barriers in K-Pop ..."). When the daily mail arrives it fills in
  length, format, languages, links.
- Cards sorted by date. Date filter from-to at the top; default = last 14 days (+ all coming soon).
- Subtitle languages count for the recommendation (not ignored). Format (Vertical/Square) is NOT used; only shown.
- 10 best partners, specific rather than the biggest outlets (they would appear everywhere). Optional "add-on":
  2-5 extra suggestions. Prefer partners with e-mail; no state-controlled media. A partner shows a reference where else
  it is recommended ("also recommended for: ..."). Recommendations are computed in the browser from the current
  video list and data, so they always update.
- Export: same as the other pages (PDF / Word / Excel); media and NGOs in one file.
- Mail: one mail per video per partner, English, from a general template that is adapted per video (see
  `config/releases_mail.yaml`, to be created). Download as `.eml` draft (as in the UNIFIL examples: `X-Unsent: 1`,
  plain + HTML part, gaps in yellow). No footer rules text. Greeting "Dear [Salesforce contact name]," stays a gap.

## Mail template (from the owner's UNIFIL examples, 5 partners)
Subject: `Free to license: new UN feature on <topic>`. Body: why now; "we are offering a new <length> <type>, free of
charge"; **Title** (length, language); description; ONE personal sentence "We thought it could be a good fit for
your coverage of <angle>" (An-Nahar: south Lebanon after UNIFIL; Antara: Indonesia's peacekeepers in Lebanon; Bernama:
Malaysia's; FPJ: India's; GBC: Ghana's = the partner's own country as a troop contributor); "How to use it" (preview
and download [link]; free one-time licence for broadcast, web and social; terms-and-conditions link); closing
sentence (two variants: with / without "long-term content partnership"); "With thanks,".

## Steps (one per session, continue only after the owner confirms "done when")
- **R1** page + drop box (text / .eml / PDF) + reading of both mail types + cards + Released/Coming soon +
  automatic move by date + merge of list and daily mail + date filter. Done when: the 5 daily mails and the
  bi-weekly list give the right cards in the right frames.
- **R2** recommendations (10 media, 10 NGOs, add-on, "also recommended for") + export.
- **R3** mail per partner (`.eml` download, ZIP for all, copy / Outlook / Gmail as on the other pages).
- **R4** (last) automatic forwarding + private storage so colleagues see the same data.

## Answers of the owner (04.12.2026), additions
- Mail: ALL mails get the sentence about a long-term content partnership; it is highlighted yellow so it can be changed or
  deleted. The terms link stays the WeTransfer link (text "Terms and Conditions for short-term use of UN media content",
  link behind it). No recipient (the sender adds it). Subject always "Free to license: new UN video on <fitting>".
- Personal sentence "good fit for your coverage of ...": prefilled from the partner's country / topic, yellow, stays.
- Preview link: Released = link from the mail (YouTube / Web TV); Coming soon = yellow gap `[link]`.
- Type of list items: guessed only from clear title words (config/releases.yaml `type_guess`).
- The bi-weekly list is a mail (pasted text or PDF); the owner drops it every 2 weeks if forwarding does not work.

## Example data on first visit (04.12.2026)
`site/data/releases-seed.json` = one-time example (generated once from the owner's first mails and the bi-weekly list of December 2026).
The owner agreed (04.12.2026) that this list may be in the public repository, so it contains future and undated entries too.
This is a one-off decision for this list: later lists and mails stay out of the repository until R4 (private storage).
Not part of the automatic update; R4 replaces it.

## R2 (built 04.12.2026): how the lists are made
Owner's wishes: layout with Released and Coming soon side by side, slimmer boxes, the yellow pages as loading screen, 10 media + 10 NGOs,
Media / NGO tick boxes, export, "also suggested for", live add-on 2-5 media (GDELT). Rules and numbers: `config/releases.yaml` `recommend`.
Done when: the owner finds the lists sensible for several real videos (they are tunable in the config, no code change).
Idea for R3 (from the owner's UNIFIL mails): the personal sentence of the mail can name the partner's country as a troop-contributing
country; a config table keyword -> countries (e.g. UNIFIL -> IDN, MYS, IND, GHA ...) could also raise such partners in the list.

## R3 (built 04.12.2026): mail per partner
Button "Mail" on every partner: preview (yellow = check / fill in), "Download draft (.eml)" (X-Unsent, plain + HTML, opens in Outlook as a draft, no recipient), "Copy mail". "Mails (.zip)" in the Export box = one .eml per partner of the ticked lists. Template: `config/releases_mail.yaml`; code: `site/assets/releases-mail.js`. The contact line (name + e-mail of the UN Video contact) is no longer shown on the cards (owner, 04.12.2026).

## R4a (built 04.12.2026): shared list ("Weg B")
Owner: first B (drop box stays, but the read videos are stored privately and shared), later A (automatic forwarding via Gmail + Apps Script).
The Worker (`worker/index.js`, `/api/releases`, behind Cloudflare Access) keeps `{v, seeded, items}` in the KV store (binding `RELEASES`). The page reads it on load,
saves after every change (version check; on a conflict it takes the colleague's list and says so). Only the read videos are stored, not the mails.
Without the binding (not set up / local test) the page works in the browser as before. **Switch-on needs one thing from the owner:** create a KV namespace
in the Cloudflare dashboard and give the ID; it goes into `wrangler.jsonc` as `kv_namespaces` (not yet added, a wrong id would stop the publishing).
R4b (later): mail forwarding (Gmail + Apps Script posts new mails to the Worker, which reads them with the same rules).

## R4b (built 04.12.2026): automatic forwarding
Flow: Outlook rule forwards the UN Video mails -> mail box (Gmail) -> filter puts the label "UN-Video" -> Apps Script `tools/releases-mail-forward.gs` (every 5 min)
POSTs the raw mail to the Worker (`/api/releases/ingest`, with a Cloudflare Access service token) -> the mail waits in KV (`inbox:...`, 60 days) ->
the next time anybody opens the Releases page it reads the mails with the same rules as the drop box, merges them into the shared list and clears them.
The drop box stays as fallback. Needs: KV (R4a), the mail box address, a Cloudflare Access service token + a Service Auth policy for the site (owner clicks, guided).
