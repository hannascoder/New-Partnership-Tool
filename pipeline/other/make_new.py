"""Potential partners outside media and NGOs -> site/data/partners-new.json (owner 08.12.2026).

  python pipeline/other/make_new.py          (after pipeline/other/fetch.py; the website check needs the open web = GitHub Actions)

1. Candidates: airlines (OpenFlights AND Wikidata agree on the IATA code, Wikidata has a website, not dissolved),
   universities (Wikidata with >= min_students AND the website is in the Hipo list; the biggest few per country),
   curated seeds (config/other_partners.yaml).  Settings: config/other_partners.yaml.
2. Left out: everything that is already in Salesforce (same name + country, or same website) or in the media / NGO lists.
3. Website check (same code as for all outlets): only organisations whose website answers are kept; seeds must also
   name the organisation on the site. Gives e-mail, contact page, social media, language.
Result items (compact): i, n, a (area), c (ISO3), w, em, cp, so, l, le (1 = language is the official language of the country),
src (source label), ck (checked on). Resumable: raw/other/checks.json keeps the checks (re-checked after 90 days).
Time limit: OTHER_MINUTES (default 300).
"""
import csv
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline" / "salesforce"))
sys.path.insert(0, str(ROOT / "pipeline" / "fetch"))
import website_check as wc  # noqa: E402
from build import load_countries, norm, core_t  # noqa: E402  (pipeline/salesforce/build.py)

RAW = ROOT / "raw" / "other"
DATA = ROOT / "site" / "data"
CFG = yaml.safe_load(open(ROOT / "config" / "other_partners.yaml", encoding="utf-8"))
MINUTES = float(os.environ.get("OTHER_MINUTES", "300"))
START = time.time()


def host(u):
    return re.sub(r"^www\d?\.", "", urllib.parse.urlsplit(u if "//" in u else "//" + u).netloc.lower())


def regdom(h):
    p = h.split(".")
    return ".".join(p[-3:]) if len(p) >= 3 and p[-2] in ("co", "com", "ac", "edu", "org", "gov") else ".".join(p[-2:])


def nid(name, iso):
    return "np-" + hashlib.sha1(f"{norm(name)}|{iso or ''}".encode()).hexdigest()[:8]


def load(name):
    p = RAW / name
    return json.load(open(p, encoding="utf-8")) if p.exists() else []


def existing():
    """names (normalised) + website hosts of everything already in Salesforce or in the media / NGO lists"""
    names, hosts = set(), set()
    def add(n, w=None):
        if n:
            names.add(norm(n))
        if w:
            hosts.add(regdom(host(w)))
    for k, v in json.load(open(DATA / "partners.json"))["p"].items():
        add(v[1])
    for it in json.load(open(DATA / "partners-extra.json"))["items"]:
        add(it["n"], it.get("w"))
    for it in json.load(open(DATA / "partners-other.json"))["items"]:
        add(it["n"])
    for f in sorted(DATA.glob("outlets-*.json")) + sorted(DATA.glob("ngos-*.json")):
        for o in json.load(open(f, encoding="utf-8")):
            add(o["n"], o.get("w"))
    return names, hosts


def build_candidates(cn, iso2to3):
    out, stats = [], {}
    ac, uc = CFG["airlines"], CFG["universities"]
    rx_air, rx_uni = re.compile(ac["exclude_name"], re.I), re.compile(uc["exclude_name"], re.I)
    # --- airlines: OpenFlights AND Wikidata
    wd = {}
    for r in load("wd_airlines.json"):
        if r.get("web") and not r.get("end"):
            wd.setdefault(r["iata"], []).append(r)
    n = 0
    for r in load("openflights.json"):
        if r["active"] != "Y" or not re.fullmatch(r"[A-Z0-9]{2}", r["iata"] or "") or rx_air.search(r["name"]):
            continue
        cands = wd.get(r["iata"], [])
        iso_of = cn.get(norm(r["country"]))
        cands = [c for c in cands if not iso_of or not c.get("iso3") or c["iso3"] == iso_of] or []
        if not cands:
            continue
        c = cands[0]
        iso = c.get("iso3") or iso_of
        if iso:
            out.append({"n": r["name"], "c": iso, "w": c["web"], "a": "airline", "src": "OpenFlights + Wikidata", "strong": 1}); n += 1
    stats["airlines"] = n
    # --- universities: Wikidata (size) AND Hipo list (website domain)
    hipo = {}
    for u in load("hipo.json"):
        for d in u["domains"]:
            hipo[d.lower()] = u
    per = {}
    for r in load("wd_universities.json"):
        if r.get("end") or not r.get("web") or not r.get("iso3") or rx_uni.search(r.get("itemLabel", "")):
            continue
        try:
            st = int(float(r["students"]))
        except (KeyError, ValueError):
            continue
        if st < uc["min_students"]:
            continue
        d = regdom(host(r["web"]))
        if not any(h == d or h.endswith("." + d) or d.endswith("." + h) for h in hipo):
            continue
        per.setdefault(r["iso3"], {})[r["itemLabel"]] = (st, r["web"])
    n = 0
    for iso, d in per.items():
        for name, (st, w) in sorted(d.items(), key=lambda kv: -kv[1][0])[: uc["top_per_country"]]:
            out.append({"n": name, "c": iso, "w": w, "a": "university", "src": "Wikidata + Hipo university list", "strong": 1}); n += 1
    stats["universities"] = n
    # --- hotel chains and railway companies: Wikidata only (the website check must name them), the best known few per country
    for cl in CFG["classes"]:
        per, n = {}, 0
        for r in load("wd_" + cl["key"] + ".json"):
            if r.get("end") or not r.get("web") or not r.get("iso3"):
                continue
            try:
                sl = int(r["sl"])
            except (KeyError, ValueError):
                continue
            if sl >= cl["min_sitelinks"]:
                per.setdefault(r["iso3"], {})[r["itemLabel"]] = (sl, r["web"])
        for iso, d in per.items():
            for name, (sl, w) in sorted(d.items(), key=lambda kv: -kv[1][0])[: cl["top_per_country"]]:
                if re.fullmatch(r"Q\d+", name):
                    continue
                out.append({"n": name, "c": iso, "w": w, "a": cl["area"], "src": "Wikidata (website checked)", "strong": 0}); n += 1
        stats[cl["key"]] = n
    # --- curated seeds
    for s in CFG["seeds"]:
        out.append({"n": s["n"], "c": s["c"], "w": s["w"], "a": s["a"], "src": "Curated list (website checked)", "strong": 0})
    stats["seeds"] = len(CFG["seeds"])
    return out, stats


def confirms(name, res):
    words = [w for w in core_t(name) if len(w) >= 4] or [w for w in core_t(name) if len(w) >= 2]
    hay = norm(" ".join([res.get("title") or "", res.get("desc") or "", res.get("home_text") or "", res.get("about") or "", res.get("final_url") or ""]))
    return not words or any(w in hay or w in hay.replace(" ", "") for w in words)


def main():
    cn, names = load_countries()
    iso2to3 = {r["iso2"]: r["iso3"] for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8"))}
    cands, stats = build_candidates(cn, iso2to3)
    ex_names, ex_hosts = existing()
    kept, dup = [], 0
    seen = set()
    for c in cands:
        k = norm(c["n"])
        if k in ex_names or any(len(k) >= 8 and (k in e or e in k) and len(e) >= 8 for e in ex_names) or regdom(host(c["w"])) in ex_hosts:
            dup += 1
            continue
        i = nid(c["n"], c["c"])
        if i in seen or (norm(c["n"]), c["a"]) in seen:   # same name twice (e.g. a group and its country entry)
            continue
        seen.add((norm(c["n"]), c["a"]))
        seen.add(i); c["i"] = i; kept.append(c)
    print(f"{len(cands)} candidates, {dup} already in Salesforce / the tool, {len(kept)} to check")
    chk_path = RAW / "checks.json"
    checks = json.load(open(chk_path)) if chk_path.exists() else {}
    cutoff = (date.today() - timedelta(days=90)).isoformat()
    todo = [c for c in kept if c["i"] not in checks or checks[c["i"]].get("ck", "") < cutoff]
    print(len(todo), "website checks to do")

    def work(c):
        if time.time() - START > MINUTES * 60:
            return c["i"], None
        try:
            _, res = wc.check({"i": c["i"], "w": c["w"]})
        except Exception as e:  # one failure never stops the run
            return c["i"], {"ck": date.today().isoformat(), "ok": 0, "err": type(e).__name__}
        r = {"ck": date.today().isoformat(), "ok": 0}
        if res.get("status") == "ok":
            r["ok"] = 1
            r["name_ok"] = 1 if confirms(c["n"], res) else 0
            r["w"] = res.get("final_url") or c["w"]
            dom = wc.host(r["w"])
            mails = [e for e in (res.get("emails") or []) if dom and e.lower().split("@")[1].endswith(wc.site_key(dom))] or (res.get("emails") or [])
            if mails: r["em"] = mails[0]
            if res.get("contact_url"): r["cp"] = res["contact_url"]
            if res.get("social"): r["so"] = res["social"]
            if res.get("lang"): r["pl"] = res["lang"].split("-")[0].lower()
            if res.get("last_post"): r["lp"] = res["last_post"]
        return c["i"], r
    done = 0
    with ThreadPoolExecutor(max_workers=int(os.environ.get("OTHER_WORKERS", "12"))) as ex:
        for k in range(0, len(todo), 48):
            for i, r in ex.map(work, todo[k:k + 48]):
                if r is not None:
                    checks[i] = r; done += 1
            RAW.mkdir(parents=True, exist_ok=True)
            json.dump(checks, open(chk_path, "w"), separators=(",", ":"))
            if time.time() - START > MINUTES * 60:
                print("time limit reached, continues at the next run")
                break
    langs = {r["iso3"]: r["official_languages"].split(";") for r in csv.DictReader(open(ROOT / "config" / "official_languages.csv", encoding="utf-8"))}
    lang_codes = {r["code"]: r["code"] for r in csv.DictReader(open(ROOT / "config" / "languages.csv", encoding="utf-8"))}
    iso1 = {r["iso639_1"]: r["code"] for r in csv.DictReader(open(ROOT / "config" / "languages.csv", encoding="utf-8")) if r["iso639_1"]}
    items, dropped = [], {"no website answer": 0, "name not on website": 0, "not checked yet": 0}
    for c in kept:
        r = checks.get(c["i"])
        if not r:
            dropped["not checked yet"] += 1; continue
        if not r.get("ok"):
            dropped["no website answer"] += 1; continue
        if not c["strong"] and not r.get("name_ok"):
            dropped["name not on website"] += 1; continue
        it = {"i": c["i"], "n": c["n"], "a": c["a"], "c": c["c"], "w": r["w"], "src": c["src"], "ck": r["ck"]}
        for k in ("em", "cp", "so", "lp"):
            if r.get(k): it[k] = r[k]
        pl = iso1.get(r.get("pl", ""))
        if pl:
            it["l"] = [pl]
        else:
            it["l"] = [l for l in langs.get(c["c"], []) if l in lang_codes]; it["le"] = 1
        items.append(it)
    # permanent missions: one for every UN member state that has none in Salesforce yet (no website check: the list of member states is the source)
    have = {x["c"] for x in json.load(open(DATA / "partners-other.json"))["items"] if x["a"] == "mission"}
    nm = 0
    for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8")):
        if r["status"] == "member" and r["iso3"] not in have:
            name = f"Permanent Mission of {r['name']} to the United Nations"
            items.append({"i": nid(name, r["iso3"]), "n": name, "a": "mission", "c": r["iso3"], "src": "UN member states (config/countries.csv)",
                          "l": [l for l in langs.get(r["iso3"], []) if l in lang_codes], "le": 1})
            nm += 1
    print(nm, "permanent missions added for member states without one in Salesforce")
    items.sort(key=lambda x: (x["a"], x["n"].lower()))
    DATA.joinpath("partners-new.json").write_text(json.dumps({"built": date.today().isoformat(), "items": items}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    import collections
    print("kept", len(items), "by area", dict(collections.Counter(i["a"] for i in items)), "| with e-mail", sum(1 for i in items if i.get("em")), "| dropped", dropped, "| candidate sources", stats)


if __name__ == "__main__":
    main()
