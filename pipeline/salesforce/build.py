"""Salesforce partner list -> data files for the website (owner 07.12.2026; PUBLIC since 08.12.2026, no encryption any more).

The Salesforce report is CONFIDENTIAL and the repository is public. So the matching result
(outlet id -> Salesforce status) is encrypted (AES-256-GCM, key from a passphrase with PBKDF2)
and only the ciphertext is committed: site/data/partners.json. The website asks for the
passphrase once (assets/partners.js) and decrypts in the browser.

  python pipeline/salesforce/build.py <report.xlsx> [out_dir]

- <report.xlsx>: Salesforce report "Accounts Report for Database" (columns Account Name, Type,
  Region, Billing Country, Last Activity; the status is the group heading above each block).
- out_dir (default ./private, git-ignored): readable Excel files for the owner (never commit them).
Matching = name + country only (the report has no website). Tiers: "yes" (same name),
"probable" (same name apart from words like Radio/TV/FM, or part of a longer name) -> flagged on the site;
"check" (similar) -> only in the Excel for a manual decision (decisions can go into
config/salesforce_decisions.csv, which is NOT private: ids only, no names).
"""
import base64, collections, csv, difflib, hashlib, json, os, re, secrets, sys, unicodedata
from pathlib import Path

import openpyxl
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = Path(__file__).resolve().parents[2]
ITER = 250_000


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower().replace("&", " and ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


GEN = set("the a an of de la le el los las do da du das dos and y e et radio radios tv television televisao tele canal emisora emisoras stereo estereo hd digital sa ltd llc inc corp fm am".split())
MEDIUM = {"radio": "radio", "radios": "radio", "tv": "tv", "television": "tv", "televisao": "tv", "tele": "tv", "canal": "tv"}
toks = lambda s: norm(s).split()
core_t = lambda s: [w for w in toks(s) if w not in GEN and not re.fullmatch(r"[\d.]+", w)]
medium = lambda s: {MEDIUM[w] for w in toks(s) if w in MEDIUM}

COUNTRY_EXTRA = {"usa": "USA", "the us": "USA", "us": "USA", "united states": "USA", "drc": "COD", "democratic republic of the congo drc": "COD", "uk": "GBR",
                 "russia": "RUS", "south korea": "KOR", "korea": "KOR", "iran": "IRN", "syria": "SYR", "venezuela": "VEN", "bolivia": "BOL", "tanzania": "TZA",
                 "vietnam": "VNM", "laos": "LAO", "moldova": "MDA", "ivory coast": "CIV", "cote d ivoire": "CIV", "taiwan": "TWN", "palestine": "PSE",
                 "palestine territory known as": "PSE", "czech republic": "CZE", "congo": "COG", "republic of the congo": "COG", "brunei": "BRN",
                 "netherlands": "NLD", "puerto rico": "PRI", "hong kong": "HKG", "china hong kong": "HKG", "kosovo": "XKX", "guadeloupe": "GLP", "aruba": "ABW"}


def load_countries():
    cn, names = dict(COUNTRY_EXTRA), {}
    for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8")):
        names[r["iso3"]] = r["name"]
        for nm in [r["name"]] + [a for a in r["aliases"].split(";") if a]:
            cn[norm(nm)] = r["iso3"]
    return cn, names


def read_report(path):
    rows = list(openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True))
    out, status = [], None
    for i, r in enumerate(rows[9:], 9):
        if r[1] == "Subtotal":
            continue
        if r[1] == "Total" or (r[1] or "").startswith("Confidential"):
            break
        if i == 9:
            status = "(no status)"
        elif r[1] not in (None, ""):
            status = r[1]
        if r[3] is None:
            continue
        out.append(dict(row=i + 1, status=status, name=str(r[3]).strip(), type=r[4] or "", region=r[5] or "", country=r[6] or "", last=str(r[7] or "")))
    return out


def load_tool():
    tool = []
    for f in sorted((ROOT / "site" / "data").glob("outlets-*.json")) + sorted((ROOT / "site" / "data").glob("ngos-*.json")):
        for o in json.load(open(f, encoding="utf-8")):
            tool.append(dict(id=o["i"], name=o["n"], iso=o.get("c"), web=o.get("w") or "", kind="NGO" if o.get("ng") else "Media"))
    return tool


def match(sf, tool, cn, names):
    full, bytok = collections.defaultdict(list), collections.defaultdict(list)
    for t in tool:
        for p in {t["name"]} | set(re.split(r"\s+[-–/|]\s+", t["name"])):
            full[norm(p)].append(t)
            ct = core_t(p)
            for w in set(ct):
                if len(w) >= 4:
                    bytok[w].append((t, " ".join(ct), p))
    compat = lambda iso, t: (not iso) or (not t["iso"]) or iso == t["iso"]
    for s in sf:
        c = s["country"]
        iso = cn.get(norm(c)) or cn.get(norm(re.sub(r"\(.*?\)", "", c)))
        s["iso"], s["tier"], s["m"] = iso, "no", None
        n, ct = norm(s["name"]), core_t(s["name"])
        L = [t for t in full.get(n, []) if compat(iso, t)]
        if L and len(n) > 2:
            L.sort(key=lambda t: (t["iso"] != iso, norm(t["name"]) != n))
            s["tier"], s["m"] = ("yes" if norm(L[0]["name"]) == n else "probable"), L[0]
            continue
        cname = set(norm(names.get(iso, "")).split()) if iso else set()
        distinct = [w for w in ct if w not in cname and len(w) >= 3]
        if not distinct or not iso:
            continue
        cands, seen = [], set()
        for w in set(distinct):
            for t, tc, p in bytok.get(w, []):
                if (t["id"], p) in seen or t["iso"] != iso:
                    continue
                seen.add((t["id"], p))
                ds = {x for x in toks(s["name"]) if x.isdigit() and len(x) <= 2}
                dt = {x for x in toks(p) if x.isdigit() and len(x) <= 2}
                if ds and dt and ds != dt:
                    continue
                ms, mt = medium(s["name"]), medium(p)
                if ms and mt and not (ms & mt):
                    continue
                cands.append((difflib.SequenceMatcher(None, " ".join(ct), tc).ratio(), t))
        if cands:
            r, t = max(cands, key=lambda x: x[0])
            if r >= 0.999:
                s["tier"], s["m"] = "probable", t
            elif r >= 0.85:
                s["tier"], s["m"] = "check", t
    return sf


def apply_decisions(sf):
    """config/salesforce_decisions.csv: tool_id,salesforce_row,decision (yes/no) for the 'check' tier. Ids and row numbers only."""
    p = ROOT / "config" / "salesforce_decisions.csv"
    if not p.exists():
        return
    d = {(r["salesforce_row"], r["tool_id"]): r["decision"] for r in csv.DictReader(open(p, encoding="utf-8"))}
    for s in sf:
        if s["tier"] == "check" and (str(s["row"]), s["m"]["id"]) in d:
            s["rename"] = True
            s["tier"] = "yes" if d[(str(s["row"]), s["m"]["id"])] == "yes" else "no"
            if s["tier"] == "no":
                s["m"] = None


def encrypt(obj, passphrase=None):
    """Since 08.12.2026 the Salesforce data is PUBLIC (owner: no privacy needed any more): written as plain JSON.
    The name is kept so the other scripts keep working."""
    return obj


# ---- accounts that are not in the tool: added as entries of their own (owner 07.12.2026, step S2) ----
SKIP_STATUSES = {"Duplicate", "Administrative"}   # all other statuses are added (owner 07.12.2026: Current first, then the rest)
NOT_MEDIA_TYPES = {"UN Office", "Mission", "Airline", "Academia", "Private sector", "Distributor", "IFE Content Distributor", "Internal",
                   "Content Service Provider (CSP)"}
MEDIA_TYPES = {"Broadcaster", "Online News Platform", "Radio", "Streaming Video", "News Aggregator", "Media Group", "Streaming Audio",
               "News Agency", "Online Radio"}
MEDIA_WORDS = re.compile(r"radio|rádio|\btv\b|tele|televis|\bfm\b|\bam\b|news|noticias|notícias|press|prensa|diario|times|post|journal|daily|tribune|herald|media|"
                         r"broadcast|canal|rtv|channel|network|magazin|revista|gazette|cadena|emisora|voz\b|voice|stereo|estéreo|\d{2,3}[.,]\d\s*fm|"
                         r"\b[kwxy][a-z]{2,3}\b|diffusion|rundfunk|omroep|nyheter|zeitung|jornal|folha|periodico|periódico|agency|agencia|agence|express|observer|review|"
                         r"\bnet\b|online|digital|studio|production|film|video|vision|visión|podcast|music|sound|audio|stream", re.I)
NGO_WORDS = re.compile(r"foundation|fundaci|association|asociaci|associa|organi[sz]ation|organizaci|institute|instituto|ngo\b|\bong\b|charity|council|society|church|iglesia|"
                       r"university|universidad|universit|college|school|ministry|ministerio|government|department|commission|comisi", re.I)
CHANNEL_WORDS = [("radio", re.compile(r"radio|rádio|\bfm\b|\bam\b|emisora|stereo|estéreo", re.I)), ("tv", re.compile(r"\btv\b|tele|televis|canal|\bvision|visión", re.I))]
CHANNEL_BY_TYPE = {"Radio": ["radio"], "Online Radio": ["radio", "website"], "Streaming Audio": ["website"], "Online News Platform": ["website"],
                   "News Aggregator": ["website"], "Streaming Video": ["website"], "News Agency": ["website"]}


CHANNEL_BY_ACCOUNT_TYPE = {"Radio": "radio", "TV": "tv", "Digital News": "website", "VOD": "website", "CSP": "website"}


def extra_id(name, iso):
    return "sf-" + hashlib.sha1(f"{norm(name)}|{iso or ''}".encode()).hexdigest()[:8]


def classify_extra(s):
    """-> 'media' or a reason why the account fits no media category (reported to the owner)."""
    t = s["type"]
    if t in NOT_MEDIA_TYPES:
        return f"type {t}"
    if t in MEDIA_TYPES:
        return "media"
    if NGO_WORDS.search(s["name"]) and not re.search(r"radio|tv\b|television|news|noticias|fm\b", s["name"], re.I):
        return "looks like an organisation / institution (not media)"
    return "media" if MEDIA_WORDS.search(s["name"]) else "no media word in the name, type unknown"


AREAS = None


def load_areas():
    """config/salesforce_areas.yaml: which page an account belongs to (media / ngo / area on 'Other partners')."""
    global AREAS
    if AREAS is None:
        import yaml
        AREAS = yaml.safe_load(open(ROOT / "config" / "salesforce_areas.yaml", encoding="utf-8"))
        for r in AREAS["name_rules"]:
            r["rx"] = re.compile(r.get("regex") or "(?!)", re.I)
    return AREAS


def infer_country(name, cn):
    """Country named inside the account name, e.g. 'Eswatini Mission' -> ESW. Only names of 4+ letters, longest first."""
    n = " " + norm(name) + " "
    for k in sorted(cn, key=len, reverse=True):
        if len(k) >= 4 and " " + k + " " in n:
            return cn[k]
    return None


def route(s):
    """-> 'media' | 'ngo' | area id of the page 'Other partners'.
    Order: Salesforce type; then the name rules up to the marker {to: "@maps"} (mission, strong media words, airline, university, government);
    then the export's account type and industry (account_type_map / industry_map); then the remaining name rules (NGO words, weak media words)."""
    A = load_areas()
    to = A["type_map"].get(s["type"])
    if to:
        return to
    after = False
    for r in A["name_rules"]:
        if r["to"] == "@maps":
            after = True
            x = s.get("x") or {}
            for t in x.get("ty", []):
                if A.get("account_type_map", {}).get(t):
                    return A["account_type_map"][t]
            if A.get("industry_map", {}).get(s.get("industry")):
                return A["industry_map"][s["industry"]]
            continue
        if r["rx"].search(s["name"]):
            return r["to"]
    return "unsorted"


_RULES = None


def scope_estimate():
    global _RULES
    if _RULES is None:
        import yaml
        _RULES = (yaml.safe_load(open(ROOT / "config" / "rules.yaml", encoding="utf-8")).get("scope") or {}).get("estimate") or {}
    return _RULES


def make_extra(s, langs, lang_codes, kind="media"):
    iso = s["iso"]
    ch = list(CHANNEL_BY_TYPE.get(s["type"], []))
    for c, rx in CHANNEL_WORDS:
        if rx.search(s["name"]) and c not in ch:
            ch.append(c)
    x = s.get("x") or {}
    e = {"i": extra_id(s["name"], iso), "n": s["name"], "c": iso or "", "p": 0.1, "r": 99999, "s": ["salesforce"], "sz": 5,
         "l": [l for l in langs.get(iso, []) if l in lang_codes], "le": 1, "sfr": s["region"]}
    if x.get("lg"):   # the language Salesforce knows: not an estimate any more
        e["l"] = [l for l in x["lg"] if l in lang_codes]; e.pop("le")
    for t in x.get("ty", []):
        c = CHANNEL_BY_ACCOUNT_TYPE.get(t)
        if c and c not in ch:
            ch.append(c)
    if ch:
        e["ch"] = ch
    if kind == "ngo":
        e.pop("ch", None); e["ng"] = 1; e["ok"] = "ngo"
    else:
        e["o"] = ["news_agency" if s["type"] == "News Agency" else "news_outlet", None]
        # scope estimate with the same rule as for all other media (config/rules.yaml scope.estimate.channel_scope)
        chs = set(e.get("ch") or [])
        for r in scope_estimate().get("channel_scope") or []:
            if chs & set(r["any"]) and not chs & set(r.get("none", [])):
                e["sc"] = [r["scope"], "Estimate: a radio station (no TV or print) with nothing that points further (most such stations serve one place)"]
    return e


def regdom(u):
    h = re.sub(r"^https?://", "", (u or "").lower()).split("/")[0].split("?")[0]
    h = re.sub(r"^www\d?\.", "", h)
    p = h.split(".")
    return ".".join(p[-3:]) if len(p) >= 3 and p[-2] in ("co", "com", "ac", "edu", "org", "gov", "net") else ".".join(p[-2:])


SHARED_HOSTS = {"blogspot.com", "wordpress.com", "wixsite.com", "weebly.com", "es.tl", "facebook.com", "youtube.com", "google.com", "linktr.ee", "tumblr.com", "medium.com", "instagram.com", "twitter.com", "x.com", "live.com", "sites.google.com"}


def match_by_site(sf, tool):
    """Accounts / leads whose Salesforce website is the website of a tool entry (same country or unknown) count as that entry."""
    by = collections.defaultdict(list)
    for t in tool:
        if t["web"]:
            by[regdom(t["web"])].append(t)
    n = 0
    for s in sf:
        w = (s.get("x") or {}).get("w")
        if s.get("tier") != "no" or not w or "." not in regdom(w):
            continue
        d = regdom(w)
        cands = [t for t in by.get(d, []) if (not s.get("iso")) or (not t["iso"]) or s["iso"] == t["iso"]]
        if d in SHARED_HOSTS or len(cands) != 1:   # blog platforms and websites with several tool entries are ambiguous: name matching decides
            continue
        s["tier"], s["m"] = "probable", cands[0]; n += 1
    return n


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    export = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--export=")), None)
    report, out = Path(args[0]), Path(args[1] if len(args) > 1 else ROOT / "private")
    pw = None
    cn, names = load_countries()
    if report.suffix == ".json":   # an earlier run saved the matching (private/salesforce_match.json): no new report needed
        sf = json.load(open(report, encoding="utf-8"))
    else:
        sf = read_report(report)
        match(sf, load_tool(), cn, names)
        apply_decisions(sf)
    if export:   # the Salesforce data export (09.12.2026): details, status, languages, leads
        import export as sfexport
        X = sfexport.load(export)
        print("export: attached details to", sfexport.attach(sf, X), "of", len(sf), "accounts;", len(X["leads"]), "open leads")
        tool = load_tool()
        print("matched by website:", match_by_site(sf, tool))
        known = {norm(s["name"]) for s in sf}
        leads = [dict(row=100000 + i, type="", region="", last="", **l) for i, l in enumerate(X["leads"]) if norm(l["name"]) not in known]
        match(leads, tool, cn, names)
        print("matched leads by website:", match_by_site(leads, tool))
        sf = sf + leads
        print(len(leads), "leads that are not an account yet")
    flags = {}
    for s in sf:
        if s["tier"] in ("yes", "probable") and s["m"]["id"] not in flags:
            flags[s["m"]["id"]] = [s["status"], s["name"]] + ([1] if s.get("rename") else [])
        elif s["tier"] in ("yes", "probable") and s["status"] == "Current":
            flags[s["m"]["id"]][0] = "Current"  # several accounts for one outlet: Current wins
    # accounts that are not in the tool
    langs = {r["iso3"]: r["official_languages"].split(";") for r in csv.DictReader(open(ROOT / "config" / "official_languages.csv", encoding="utf-8"))}
    lang_codes = {r["code"] for r in csv.DictReader(open(ROOT / "config" / "languages.csv", encoding="utf-8"))}
    extras, others, unclassified, seen = [], [], [], set()
    A = load_areas()
    for s in sf:
        if s["tier"] != "no":
            continue
        if s["status"] in SKIP_STATUSES:
            unclassified.append((s, "status " + s["status"] + " (not added)"))
            continue
        where = route(s)
        iso = s["iso"] or infer_country(s["name"], cn)
        s["iso"] = iso
        if where in ("media", "ngo") and not iso:
            others.append((s, "unsorted", "country missing (would be " + where + ")"))
        elif where in ("media", "ngo"):
            e = make_extra(s, langs, lang_codes, where)
            if e["i"] in seen:
                continue
            seen.add(e["i"]); extras.append(e)
            flags[e["i"]] = [s["status"], s["name"]]
        else:
            others.append((s, where, ""))
    oitems, oseen = [], set()
    for s, area, note in others:
        i = extra_id(s["name"], s["iso"])
        if i in oseen:
            continue
        oseen.add(i)
        it = {"i": i, "n": s["name"], "st": s["status"], "a": area, "c": s["iso"] or "", "sfr": s["region"], "t": s["type"],
              "l": [l for l in langs.get(s["iso"], []) if l in lang_codes], "le": 1}
        if (s.get("x") or {}).get("lg"):
            it["l"] = [l for l in s["x"]["lg"] if l in lang_codes]; it.pop("le")
        if note:
            it["note"] = note
        oitems.append(it)
    details, seeds_new = {}, {}
    def put_detail(i, s):
        x = s.get("x")
        if not x:
            return
        if i not in details or s["status"] == "Current":
            details[i] = x
    for s in sf:
        if s["tier"] in ("yes", "probable"):
            put_detail(s["m"]["id"], s)
    for e in extras:
        pass
    id_of = {}
    for s in sf:
        if s["tier"] == "no" and s["status"] not in SKIP_STATUSES:
            id_of.setdefault(extra_id(s["name"], s["iso"]), s)
    for i, s in id_of.items():
        put_detail(i, s)
        w = (s.get("x") or {}).get("w")
        if w and not w.lower().startswith(("mailto:",)):
            seeds_new[i] = {"w": w if re.match(r"https?://", w, re.I) else "http://" + w, "q": "certain", "src": "sf"}
    import yaml as _y
    (ROOT / "site" / "data" / "sf-categories.json").write_text(json.dumps(_y.safe_load(open(ROOT / "config" / "salesforce_categories.yaml", encoding="utf-8")), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (ROOT / "site" / "data" / "sf-details.json").write_text(json.dumps({"built": "2026-12-09", "d": details}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sp = ROOT / "site" / "data" / "partners-seeds.json"
    cur = json.load(open(sp, encoding="utf-8")) if sp.exists() else {"s": {}}
    ext_ids = {e["i"] for e in extras}
    for i, v in seeds_new.items():
        if i in ext_ids:
            cur["s"][i] = v   # a website from Salesforce is better than a guessed one
    sp.write_text(json.dumps(cur, ensure_ascii=False), encoding="utf-8")
    print("details for", len(details), "entries;", sum(1 for i in seeds_new if i in ext_ids), "websites from Salesforce as seeds")
    (ROOT / "site" / "data" / "partners-other.json").write_text(json.dumps(encrypt({"items": oitems}, pw)), encoding="utf-8")
    json.dump({"areas": A["areas"]}, open(ROOT / "site" / "data" / "other-areas.json", "w", encoding="utf-8"), ensure_ascii=False)
    (ROOT / "site" / "data" / "partners-extra.json").write_text(json.dumps(encrypt({"items": extras}, pw)), encoding="utf-8")
    out.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Passen in keine Kategorie"
    ws.append(["SF-Status", "Account Name", "Type (Salesforce)", "Region (Salesforce)", "Land (Salesforce)", "Grund"])
    for s, why in unclassified:
        ws.append([s["status"], s["name"], s["type"], s["region"], s["country"], why])
    wb.save(out / "Passen_in_keine_Kategorie.xlsx")
    print(len(extras), "new media/NGO entries;", len(oitems), "on Other partners;", len(unclassified), "skipped (status)")
    print("by area:", collections.Counter(i["a"] for i in oitems), "| NGO entries:", sum(1 for e in extras if e.get("ng")))
    enc = encrypt({"built": "2026-12-07", "p": flags}, pw)
    (ROOT / "site" / "data" / "partners.json").write_text(json.dumps(enc), encoding="utf-8")
    out.mkdir(parents=True, exist_ok=True)
    json.dump(sf, open(out / "salesforce_match.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(len(sf), "accounts;", collections.Counter(s["tier"] for s in sf), "->", len(flags), "tool entries flagged")
    import dedupe   # sure duplicates between Salesforce-only entries and public entries (same website + like names) are merged
    m, l = dedupe.run()
    print("duplicates: merged automatically", m, "| listed in reports/salesforce_possible_duplicates.md:", l)


if __name__ == "__main__":
    main()
