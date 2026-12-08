"""Salesforce-only entries: find website, contact, language and topics (step S2b, owner 07.12.2026).

Runs in GitHub Actions (.github/workflows/salesforce-enrich.yml): Wikidata and the open web are not
reachable from the cloud session. The workflow log is PUBLIC, so this script prints COUNTS ONLY, never names.

  SF_PASSPHRASE=... python pipeline/salesforce/enrich.py

Reads   site/data/partners-extra.enc.json   (the entries, encrypted; made by build.py)
Writes  site/data/partners-enrich.enc.json  {id: {fields to add to the entry}}  (encrypted; the browser merges it)
Per entry (only entries not done in the last RECHECK_DAYS days; progress is saved every 50 entries,
so a run that hits the time limit continues where it stopped):
  0. Radio Browser + iptv-org (raw/, already in the repository): exactly the same name in the same country, one website only.
  1. Wikidata search by name; accepted only when the name is (nearly) the same and the country fits.
     -> website (P856), language(s) (P407 -> ISO 639-3)
  1b. Web search (Brave Search API, free plan, secret BRAVE_API_KEY; skipped without the key) for the rest: the result is
     accepted only when the website itself confirms the entry: every distinctive word of the name appears in the page
     title / description / address AND the country fits (domain ending or the country named on the page). Directories,
     social networks, Wikipedia and app stores are never accepted as "the website".
  2. If a website is known: the same website check as for all outlets (home page + About + contact page,
     robots.txt respected) -> e-mail, contact page, social media, page language, last article date
  3. Topics: the same keyword lists as for all outlets (config/topic_keywords.yaml, pipeline/classify/topic_text.py)
Fields are in the compact format of site/data/outlets-N.json (w, em, cp, so, l, ch, tp, lp, wd) and null removes a field.
"""
import difflib
import gzip
import json
import os
import sys
import threading
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline" / "fetch"))
sys.path.insert(0, str(ROOT / "pipeline" / "classify"))
import base64  # noqa: E402
import csv  # noqa: E402
import re  # noqa: E402

from cryptography.hazmat.primitives import hashes  # noqa: E402
from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # noqa: E402
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC  # noqa: E402

import build as sfbuild  # noqa: E402  (encrypt, norm)
import common  # noqa: E402
import website_check as wc  # noqa: E402
from topic_text import Matcher  # noqa: E402

API = "https://www.wikidata.org/w/api.php"
MINUTES = float(os.environ.get("SF_MINUTES", "300"))
RECHECK_DAYS = int(os.environ.get("SF_RECHECK_DAYS", "90"))
START = time.time()
DATA = ROOT / "site" / "data"
norm = sfbuild.norm


def decrypt(enc, pw):
    b = base64.b64decode
    key = PBKDF2HMAC(hashes.SHA256(), 32, b(enc["salt"]), enc["iter"]).derive(pw.encode())
    return json.loads(AESGCM(key).decrypt(b(enc["iv"]), b(enc["ct"]), None))


def wd(params):
    return json.loads(common.get(API, {**params, "format": "json"}, timeout=40, tries=3))


_country_iso = {}


def iso_of_country(qid, cache=_country_iso):
    """Wikidata country item -> ISO alpha-3 (P298)."""
    if qid not in cache:
        try:
            ent = wd({"action": "wbgetentities", "ids": qid, "props": "claims"})["entities"][qid]
            v = [s["mainsnak"]["datavalue"]["value"] for s in ent.get("claims", {}).get("P298", []) if "datavalue" in s["mainsnak"]]
            cache[qid] = v[0] if v else None
        except Exception:
            cache[qid] = None
    return cache[qid]


def claim_ids(ent, pid):
    out = []
    for s in ent.get("claims", {}).get(pid, []):
        v = s.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(v, dict) and v.get("id"):
            out.append(v["id"])
        elif isinstance(v, str):
            out.append(v)
    return out


def same_name(a, b):
    ta, tb = sfbuild.core_t(a), sfbuild.core_t(b)
    if not ta or not tb:
        return False
    return difflib.SequenceMatcher(None, " ".join(ta), " ".join(tb)).ratio() >= 0.88


def wikidata_lookup(item, lang_by_qid):
    """-> {"w": website, "l": [iso639-3]} or {}"""
    try:
        hits = wd({"action": "wbsearchentities", "search": item["n"][:100], "language": "en", "uselang": "en", "limit": 6, "type": "item"}).get("search", [])
        hits += wd({"action": "wbsearchentities", "search": item["n"][:100], "language": "es", "limit": 3, "type": "item"}).get("search", []) if not hits else []
    except Exception:
        return {}
    ids = [h["id"] for h in hits if same_name(item["n"], h.get("label", "")) or any(same_name(item["n"], a) for a in h.get("aliases", []) or [])]
    if not ids:
        return {}
    try:
        ents = wd({"action": "wbgetentities", "ids": "|".join(ids[:5]), "props": "claims|labels", "languages": "en"})["entities"]
    except Exception:
        return {}
    for q in ids[:5]:
        ent = ents.get(q) or {}
        if "Q5" in claim_ids(ent, "P31"):
            continue  # a person
        ctry = {iso_of_country(c) for c in claim_ids(ent, "P17") + claim_ids(ent, "P495")}
        ctry.discard(None)
        if item["c"] and ctry and item["c"] not in ctry:
            continue
        sites = claim_ids(ent, "P856")
        if not sites and not ctry:
            continue  # nothing to go on
        langs = []
        for lq in claim_ids(ent, "P407") + claim_ids(ent, "P37"):
            if lq not in lang_by_qid:
                try:
                    le = wd({"action": "wbgetentities", "ids": lq, "props": "claims"})["entities"][lq]
                    lang_by_qid[lq] = (claim_ids(le, "P220") or [None])[0]
                except Exception:
                    lang_by_qid[lq] = None
            if lang_by_qid[lq]:
                langs.append(lang_by_qid[lq])
        out = {}
        if sites:
            out["w"] = sites[0]
        if langs:
            out["l"] = langs
        if out:
            return out
    return {}


# ---------------------------------------------------------------- 0. local open data (Radio Browser, iptv-org)
ART = set("the a an of de la le el los las do da du das dos and y e et".split())
LOCAL = None


def strict_key(n):
    t = [w for w in norm(n).split() if w not in ART and not re.fullmatch(r"[\d.]+", w) and w not in ("fm", "am", "hd")]
    return " ".join(t)


def local_index():
    global LOCAL
    if LOCAL is None:
        LOCAL = {}
        iso2 = {r["iso2"]: r["iso3"] for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8"))}
        add = lambda c, n, w: LOCAL.setdefault((iso2[c], strict_key(n)), set()).add(w)
        for f, load in (("radio_browser", lambda r: [(r.get("countrycode"), r.get("name") or "", r.get("homepage"))]),
                        ("iptv_org", lambda r: [(r.get("country"), n, r.get("website")) for n in [r.get("name") or ""] + (r.get("alt_names") or [])])):
            p = ROOT / "raw" / f / "data.json.gz"
            if p.exists():
                for r in json.load(gzip.open(p, "rt", encoding="utf-8")):
                    for c, n, w in load(r):
                        if w and c in iso2 and strict_key(n):
                            add(c, n, w)
    return LOCAL


def local_lookup(item):
    w = local_index().get((item["c"], strict_key(item["n"])))
    return sorted(w)[0] if w and len(w) == 1 else None  # more than one different website: not exact, skip


# ---------------------------------------------------------------- 1b. web search with confirmation
BRAVE = os.environ.get("BRAVE_API_KEY", "").strip()
SEARCH_MAX = int(os.environ.get("SF_SEARCH_MAX", "1500"))
_search = {"n": 0, "last": 0.0, "lock": threading.Lock()}
NOT_SITE = ("wikipedia.", "wikiwand.", "wikidata.", "facebook.", "instagram.", "twitter.", "x.com", "linkedin.", "youtube.", "youtu.be", "tiktok.",
            "apps.apple.", "play.google.", "tuningaradio.", "radio-browser.", "radio.garden", "onlineradiobox.", "zeno.fm", "tunein.", "mytuner",
            "radio.net", "radios.com", "streamitter.", "live-radio", "fmradiofree.", "radiosaovivo", "radiolocale", "osiris.sn", "tripadvisor.", "yelp.",
            "bloomberg.com/profile", "crunchbase.", "zoominfo.", "dnb.com", "opencorporates.", "pinterest.", "reddit.", "amazon.", "ebay.", "imdb.", "mapcarta.",
            "yellowpages", "paginasamarillas", "google.com", "bing.com", "archive.org", "scribd.", "issuu.")
CCTLD = {}


def brave(query):
    with _search["lock"]:
        if _search["n"] >= SEARCH_MAX:
            return []
        wait = 1.1 - (time.time() - _search["last"])
        if wait > 0:
            time.sleep(wait)
        _search["n"] += 1
        _search["last"] = time.time()
    try:
        body = common.get("https://api.search.brave.com/res/v1/web/search", {"q": query, "count": 8, "safesearch": "off"}, timeout=30, tries=2)
    except Exception:
        return []
    return [(r.get("url") or "", (r.get("title") or "") + " " + (r.get("description") or "")) for r in json.loads(body).get("web", {}).get("results", [])]


def country_names(iso):
    if not CCTLD:
        for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8")):
            CCTLD[r["iso3"]] = (r["iso2"].lower(), [norm(r["name"])] + [norm(a) for a in r["aliases"].split(";") if a])
    return CCTLD.get(iso, ("", []))


def confirms(item, url, text, res):
    """The website itself must confirm the entry: all distinctive words of the name + the country."""
    words = [w for w in sfbuild.core_t(item["n"]) if len(w) >= 3]
    if not words:
        return False
    hay = norm(" ".join([text or "", res.get("title") or "", res.get("desc") or "", urllib.parse.urlsplit(url).netloc.replace(".", " ").replace("-", " ")]))
    # a call sign / short name may be glued into the domain (wusb -> wusb.fm): compare without spaces too
    flat = hay.replace(" ", "")
    if not all(w in hay or w in flat for w in words):
        return False
    iso2, names = country_names(item["c"])
    host = urllib.parse.urlsplit(url).netloc.lower()
    if iso2 and (host.endswith("." + iso2) or ("." + iso2 + ".") in host):
        return True
    page = norm((res.get("title") or "") + " " + (res.get("desc") or "") + " " + (res.get("about") or "") + " " + (res.get("home_text") or "") + " " + (text or ""))
    return any(n and n in page for n in names)


def soft_confirms(item, res):
    """Safety net for websites found by hand: at least one distinctive word of the name must appear on the site."""
    words = [w for w in sfbuild.core_t(item["n"]) if len(w) >= 4] or [w for w in sfbuild.core_t(item["n"]) if len(w) >= 2]
    hay = norm(" ".join([res.get("title") or "", res.get("desc") or "", res.get("home_text") or "", res.get("about") or "", res.get("final_url") or ""]))
    flat = hay.replace(" ", "")
    return not words or any(w in hay or w in flat for w in words)


def search_lookup(item):
    """-> confirmed website or None"""
    if not BRAVE:
        return None
    _, names = country_names(item["c"])
    q = f'{item["n"][:80]} {names[0] if names else ""}'.strip()
    seen = set()
    for url, text in brave(q)[:6]:
        u = url.lower()
        if not url.startswith("http") or any(b in u for b in NOT_SITE):
            continue
        site = urllib.parse.urlsplit(url)
        origin = f"{site.scheme}://{site.netloc}/"
        if origin in seen:
            continue
        seen.add(origin)
        _, res = wc.check({"i": item["i"], "w": origin})
        if res.get("status") == "ok" and confirms(item, origin, text, res):
            return origin
    return None


def topics_from_site(name, res, matcher):
    texts = {"descriptions": [x for x in (res.get("desc"), res.get("title")) if x],
             "abouts": [("website About page", res["about"])] if res.get("about") else [],
             "menu": [tuple(x) for x in res.get("nav") or []],
             "headlines": (res.get("heads") or []) + ([res["home_text"]] if res.get("home_text") else [])}
    hits = matcher.match(name=name if name.count(",") <= 1 else "", **texts)
    out = []
    base = res.get("final_url")
    for topic, h in sorted(hits.items(), key=lambda kv: kv[1]["s"]):
        e = [topic, h["s"], ("website: " if h["why"].startswith("website") else "") + h["why"], sorted(h["subs"])]
        if h.get("url") and base and h["s"] == 2:
            import urllib.parse
            e.append(urllib.parse.urljoin(base, h["url"]))
        out.append(e)
    return out


SEEDS = {}


def enrich_one(item, lang_by_qid, matcher, iso1):
    out = {"ck": date.today().isoformat(), "v": 2}
    seed = SEEDS.get(item["i"]) or {}
    if seed.get("q") != "certain":
        seed = {}  # "probable" sites wait for the owner's check (Excel), only "certain" ones are used
    if seed.get("w"):
        out["seeded"] = 1
    site = seed.get("w") or local_lookup(item)  # a website found by the guided web search (seeds.py) comes first
    found = {} if site else wikidata_lookup(item, lang_by_qid)
    site = site or found.get("w")
    if not site:
        site = search_lookup(item)
    if found.get("l"):
        out["l"], out["le"] = found["l"], None
    if site:
        _, res = wc.check({"i": item["i"], "w": site})
        if res.get("status") == "ok" and seed.get("w") and not soft_confirms(item, res):
            out["seed_rejected"] = 1  # the website found by hand does not mention the name at all: not attached (checked again in 90 days)
            return out
        if res.get("status") == "ok":
            out["w"] = res.get("final_url") or site
            out["sz"] = 4  # a website is known: "Mini" instead of "Micro (name only)"
            dom = wc.host(out["w"])
            mails = res.get("emails") or []
            mails = [e for e in mails if dom and e.lower().split("@")[1].endswith(wc.site_key(dom))] or mails
            if mails:
                out["em"] = mails[0]
            cp = res.get("contact_url")
            if cp:
                out["cp"] = cp
            if res.get("social"):
                out["so"] = res["social"]
            pl = (res.get("lang") or "").split("-")[0].lower()
            if pl in iso1 and "l" not in out:
                out["l"], out["le"] = [iso1[pl]], None
            ch = set(item.get("ch") or []) | {"website"}
            out["ch"] = sorted(ch)
            tp = topics_from_site(item["n"], res, matcher)
            if tp:
                out["tp"] = tp
            if res.get("last_post"):
                out["lp"] = res["last_post"]
        else:
            out["w"], out["wd"] = site, 1  # website known but did not answer
    return out


def main():
    pw = (os.environ.get("SF_PASSPHRASE") or "").strip()  # a pasted secret often has a trailing space / line break
    if not pw:
        sys.exit("SF_PASSPHRASE is not set")
    try:
        items = decrypt(json.load(open(DATA / "partners-extra.enc.json")), pw)["items"]
    except Exception:
        sys.exit("The passphrase in the secret SF_PASSPHRASE does not open the Salesforce file (typo? the passphrase must be exactly the one used on the website).")
    path = DATA / "partners-enrich.enc.json"
    sp = DATA / "partners-seeds.enc.json"
    SEEDS.update(decrypt(json.load(open(sp)), pw)["s"] if sp.exists() else {})
    done = decrypt(json.load(open(path)), pw)["e"] if path.exists() else {}
    cutoff = (date.today() - timedelta(days=RECHECK_DAYS)).isoformat()
    # entries done by an older version of this script without a website are tried again with the new steps
    todo = [i for i in items if i["i"] not in done or done[i["i"]].get("ck", "") < cutoff
            or (done[i["i"]].get("v", 1) < 2 and not done[i["i"]].get("w"))
            or (SEEDS.get(i["i"], {}).get("q") == "certain" and not done[i["i"]].get("w") and not done[i["i"]].get("seeded"))]
    print(f"{len(items)} entries, {len(todo)} to do, {len(done)} already done")
    matcher = Matcher(auto_kind=None)
    iso1 = {r["iso639_1"]: r["code"] for r in csv.DictReader(open(ROOT / "config" / "languages.csv", encoding="utf-8")) if r["iso639_1"]}
    lang_by_qid = {}

    def save():
        enc = sfbuild.encrypt({"e": done}, pw)
        path.write_text(json.dumps(enc), encoding="utf-8")

    def work(it):
        if time.time() - START > MINUTES * 60:
            return it["i"], None
        try:
            return it["i"], enrich_one(it, lang_by_qid, matcher, iso1)
        except Exception as e:  # one entry must never stop the run (no names in the log)
            return it["i"], {"ck": date.today().isoformat(), "err": type(e).__name__}
    n = 0
    with ThreadPoolExecutor(max_workers=int(os.environ.get("SF_WORKERS", "12"))) as ex:
        for i in range(0, len(todo), 48):
            for id_, r in ex.map(work, todo[i:i + 48]):
                if r is not None:
                    done[id_] = r
                    n += 1
            save()
            print(f"{n}/{len(todo)} done, {sum(1 for v in done.values() if v.get('w'))} with website")
            if time.time() - START > MINUTES * 60:
                print("time limit reached: run again to continue")
                break
    save()
    print("finished:", len(done), "entries,", sum(1 for v in done.values() if v.get("w")), "with a website,",
          sum(1 for v in done.values() if v.get("tp")), "with topics,", sum(1 for v in done.values() if v.get("em")), "with e-mail")


if __name__ == "__main__":
    main()
