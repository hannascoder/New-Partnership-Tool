#!/usr/bin/env python3
"""Monthly outreach list (owner, 11.12.2026): 60 partners per month that are not partners yet, random but with a good fit.

  python3 pipeline/outreach/build.py --month auto            # the current month (used by .github/workflows/outreach.yml on the 1st)
  python3 pipeline/outreach/build.py --month 2027-01 --test  # a sample list (marked "sample", replaced by the real list of that month)
  python3 pipeline/outreach/build.py --reindex               # only rebuild site/data/outreach/index.json

Reads   only PUBLIC files (site/data/*.json, config/outreach.yaml, config/outreach_decisions.csv). No colleague names, no assignments.
Writes  site/data/outreach/<YYYY-MM>.json  (the list, a snapshot: what the page shows and exports)
        site/data/outreach/index.json      (months + which partner was proposed when: the marks on the cards)
A real list is never overwritten (a list is frozen once it exists); a sample list is replaced by the real one.

Who can be proposed: not a partner yet (not "Current"). Four groups: lead (Salesforce lead), former (reactivate), dormant (Potential / no status),
new (not in Salesforce at all). The groups and their shares are in config/outreach.yaml; the page decides nothing, it only shows and exports.
The draw is seeded with the month (same month = same list) and weighted by the fit (size + UN fit + Salesforce stage + contact).
"""
import argparse
import csv
import datetime
import hashlib
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import yaml

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "site" / "data"
OUT = DATA / "outreach"
DECISIONS = ROOT / "config" / "outreach_decisions.csv"
KINDS = ["media", "ngo", "other"]


def jload(name):
    f = DATA / name
    return json.load(open(f, encoding="utf-8")) if f.exists() else None


def months_between(a, b):
    """whole months from 'YYYY-MM' / 'YYYY-MM-DD' a to b"""
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def uniform(seed, key):
    h = hashlib.sha256(f"{seed}|{key}".encode()).digest()
    return (int.from_bytes(h[:8], "big") + 1) / (2 ** 64 + 2)


def alloc(total, shares, order):
    """whole numbers that add up to `total`, as close to the shares as possible (largest remainder); order breaks ties"""
    raw = {b: total * shares.get(b, 0) for b in order}
    out = {b: int(raw[b]) for b in order}
    left = total - sum(out.values())
    for b in sorted(order, key=lambda b: (-(raw[b] - out[b]), order.index(b)))[:left]:
        if shares.get(b, 0) > 0:
            out[b] += 1
    # rounding left over because of zero shares: give it to the first bucket
    out[order[0]] += total - sum(out.values())
    return out


def load_all(cfg):
    site = jload("config.json")
    codes = site["codes"]
    countries = {c["iso3"]: c for c in site["countries"]}
    media = []
    for f in site["outlet_files"]:
        media += jload(f)
    ngos = []
    for f in site["ngo_files"]:
        ngos += jload(f)
    P = (jload("partners.json") or {}).get("p", {})
    extra = (jload("partners-extra.json") or {}).get("items", [])
    enrich = (jload("partners-enrich.json") or {}).get("e", {})
    for it in extra:  # null removes a field (same as assets/partners.js)
        for k, v in (enrich.get(it["i"]) or {}).items():
            if v is None:
                it.pop(k, None)
            else:
                it[k] = v
    det = (jload("sf-details.json") or {}).get("d", {})
    other = (jload("partners-other.json") or {}).get("items", [])
    newp = (jload("partners-new.json") or {}).get("items", [])
    areas = {a["id"]: a["label"] for a in (jload("other-areas.json") or {}).get("areas", [])}
    topics = yaml.safe_load(open(ROOT / "config" / "categories.yaml", encoding="utf-8"))["topics"]
    sdg = {t["id"] for t in topics if t.get("sdg")}
    return dict(site=site, codes=codes, countries=countries, media=media, ngos=ngos, P=P, extra=extra, det=det,
                other=other, newp=newp, areas=areas, sdg=sdg)


def region_of(countries, iso):
    """UN M49 region and the label "region · intermediate region (else subregion)" as everywhere in the tool"""
    c = countries.get(iso)
    if not c or not c.get("region"):
        return "", ""
    sub = c.get("intermediate_region") or c.get("subregion") or ""
    return c["region"], c["region"] + (" · " + sub if sub and sub != c["region"] else "")


def candidates(cfg, A, month):
    """every possible partner as one dict; the hard rules (hide, status, contact) are applied here"""
    B = cfg["buckets"]
    status_bucket = {}
    for b in ("lead", "former", "dormant"):
        for s in B[b]["status"]:
            status_bucket[s] = b
    exclude = set(cfg["exclude_status"])
    hide = cfg["hide"]
    F = cfg["fit"]
    codes, det, P, countries = A["codes"], A["det"], A["P"], A["countries"]
    ref = month + "-01"
    first = datetime.date.fromisoformat(ref)
    skipped = Counter()
    out = []

    def sfmail(d):
        if d.get("ge"):
            return d["ge"]
        for c in d.get("ct") or []:
            if c.get("e") and not c.get("s"):
                return c["e"]
        return ""

    def site_url(e, u):
        if u and u.startswith("/") and e.get("w"):
            p = urlsplit(e["w"] if "//" in e["w"] else "http://" + e["w"])
            return f"{p.scheme}://{p.netloc}{u}"
        return u or ""

    def add(e, kind):
        i = e["i"]
        d = det.get(i) or {}
        sf = P.get(i)
        status = sf[0] if sf else (e.get("st") if kind == "other" and i.startswith("sf-") else None)
        bucket = "new" if status is None else status_bucket.get(status)
        if status is not None and (status in exclude or bucket is None):
            skipped["status:" + status] += 1
            return
        last = (d.get("act") or {}).get("last") or ""
        if last and bucket in ("lead", "former", "dormant"):
            gap = months_between(last, ref)
            if gap < B[bucket].get("skip_if_contacted_within_months", 0):
                skipped["contacted recently"] += 1
                return
            if status == "Lead: Retired (if no response)" and gap < B["lead"]["retired_after_months"]:
                skipped["retired too recent"] += 1
                return
        public = kind in ("media", "ngo") and not i.startswith("sf-")
        # hard rules of the default boxes (public entries have the fields)
        ow = e.get("ow")
        if hide["state_controlled"] and ow and codes["ow"][ow[0]] == "state_controlled":
            skipped["state-controlled"] += 1
            return
        if hide["not_news"] and e.get("nn"):
            skipped["not news"] += 1
            return
        if hide["website_down"] and (e.get("wd") or e.get("ww")):
            skipped["website down"] += 1
            return
        if bucket == "new" and kind != "other":
            if hide["not_established"] and e.get("ne"):
                skipped["not established"] += 1
                return
            if e.get("sz", 5) > hide["min_size_new"]:
                skipped["too small / undocumented"] += 1
                return
        if kind == "other" and e.get("a") in F["area_exclude"]:
            skipped["area excluded"] += 1
            return
        # contact route
        em = e.get("em") or ""
        cp = site_url(e, e.get("cp"))
        sfm = sfmail(d)
        if cfg["require_contact"] and not (em or cp or sfm):
            skipped["no contact route"] += 1
            return
        name = e["n"]
        if sf and len(sf) > 2 and sf[2] and sf[1]:
            name = sf[1]
        iso = e.get("c") or ""
        reg, reg_label = region_of(countries, iso)
        # ---------------- fit ----------------
        why, fit = [], F["base"]
        if kind == "other":
            w = F["area"].get(e.get("a"), 0.5)
            fit += w
            if e.get("a") and e["a"] != "unsorted":
                why.append(A["areas"].get(e["a"], e["a"]))
        else:
            if public:
                sz = e.get("sz", 5)
                fit += F["size"].get(sz, 0)
                lab = {1: "Well-known", 2: "Mid-size", 3: "Small"}.get(sz)
                if lab:
                    why.append(lab + (" outlet" if kind == "media" else " organisation"))
            else:
                fit += F["size_unknown"]
            # UN fit: SDG topics
            tp = 0.0
            sdg_names = []
            for t in e.get("tp") or []:
                if t[0] in A["sdg"]:
                    tp += F["topic_sdg"].get(t[1], 0)
                    if t[1] <= 2:
                        sdg_names.append(t[0].replace("_", " "))
            fit += min(tp, F["topic_cap"])
            if sdg_names:
                why.append("SDG topics: " + ", ".join(sdg_names[:3]))
            up = sum(F["un_profile"].get(u, 0) for u in e.get("un") or [])
            fit += min(up, F["un_profile_cap"])
            nets = [(codes["nw"][n] if isinstance(n, int) else n) for n in e.get("nw") or []]
            if "un_relationship" in nets and kind == "media":
                fit += F["network_un_relationship"]
                why.append("Member of the SDG Media Compact")
            if kind == "ngo":
                best = max([F["ngo_status"].get(u, 0) for u in e.get("us") or []] or [0])
                fit += best
                lab = [u for u in (e.get("us") or []) if F["ngo_status"].get(u, 0) >= 1.5]
                if lab:
                    why.append("UN status: " + ", ".join(sorted(u.replace("ecosoc_", "ECOSOC ").replace("un_", "UN ").replace("_", " ") for u in lab)))
        # stage
        if bucket == "lead":
            fit += F["stage"].get(status, 0)
            why.insert(0, status + " in Salesforce")
        elif bucket == "former":
            fit += F["former_base"]
            if d.get("sv"):
                fit += F["former_uses_un_products"]
                why.append("Used UN products: " + ", ".join(d["sv"][:3]))
            if d.get("loa"):
                fit += F["former_agreement"]
                why.append("Had an agreement letter")
            why.insert(0, f"{status} partner in Salesforce")
        elif bucket == "dormant":
            if status in B["dormant"].get("unclear", []):
                why.insert(0, f"Salesforce status “{status}” is unclear: check it first")
            else:
                why.insert(0, "In Salesforce as " + status + (" (no contact known)" if not last else ""))
        # contact
        if em:
            fit += F["contact"]["email"]
            how = "e-mail"
        elif sfm:
            fit += F["contact"]["salesforce"]
            how = "e-mail from Salesforce"
        else:
            fit += F["contact"]["contact_page"]
            how = "contact page"
        why.append("Contact: " + how)
        item = {"i": i, "n": name, "k": kind, "b": bucket, "st": status or "", "c": iso, "cn": (countries.get(iso) or {}).get("name", ""),
                "rg": reg_label, "_reg": reg, "l": e.get("l") or [], "w": e.get("w") or d.get("w") or "", "em": em or sfm, "cp": cp,
                "lc": last, "fit": round(fit, 2), "why": why,
                "a": B["dormant"]["unclear_action"] if status in B["dormant"].get("unclear", []) else B[bucket]["action"], "fam": e.get("gp") or ""}
        ct = [{"n": c.get("n") or "", "t": c.get("t") or "", "e": c["e"]} for c in (d.get("ct") or []) if c.get("e") and not c.get("s")][:3]
        if ct:
            item["ct"] = ct
        if d.get("ty"):
            item["ty"] = d["ty"][:2]
        item["_w"] = max(item["fit"], 0.1) ** F["sharpness"]
        out.append(item)

    for e in A["media"]:
        add(e, "media")
    for e in A["ngos"]:
        add(e, "ngo")
    for e in A["extra"]:
        add(e, "ngo" if e.get("ng") else "media")
    for e in A["other"]:
        add(e, "other")
    for e in A["newp"]:
        add(e, "other")
    return out, skipped


def previous_lists(month, test):
    """ids proposed in earlier lists (not in the sample lists, unless this is a sample too) -> latest month"""
    got = {}
    for f in sorted(OUT.glob("20??-??.json")):
        L = json.load(open(f, encoding="utf-8"))
        if L["month"] >= month or (L.get("test") and not test):
            continue
        for it in L["items"]:
            if not it.get("r"):
                got[it["i"]] = L["month"]
    return got


def decisions_no():
    """partners the colleagues removed with "No": for good. Two places: config/outreach_decisions.csv (by hand, public ids only) and
    work/outreach_state.json (the private shared state, read from Cloudflare by pull_decisions.py; never committed). A "No" given on a
    SAMPLE list (list month ends with "s") was only a trial and does not count."""
    out = set()
    if DECISIONS.exists():
        for r in csv.DictReader(open(DECISIONS, encoding="utf-8")):
            if (r.get("decision") or "").strip().lower() == "no":
                out.add(r["id"].strip())
    state = ROOT / "work" / "outreach_state.json"
    if state.exists():
        for pid, v in (json.load(open(state, encoding="utf-8")).get("dec") or {}).items():
            if v and v[0] == "no" and not str(v[1]).endswith("s"):
                out.add(pid)
    return out


def draw(cfg, cands, month, test):
    seed = "outreach-" + month
    B = cfg["buckets"]
    order = B["order"]
    caps = cfg["caps"]
    prev = previous_lists(month, test)
    never = decisions_no()
    pool = defaultdict(list)
    dropped = Counter()
    for c in cands:
        if c["i"] in never:
            dropped["owner said No"] += 1
            continue
        if c["i"] in prev and months_between(prev[c["i"]], month) < cfg["repropose_after_months"]:
            dropped["proposed before"] += 1
            continue
        c["_key"] = -math.log(uniform(seed, c["i"])) / c["_w"]   # weighted draw without replacement (smaller = earlier)
        pool[(c["k"], c["b"])].append(c)
    for L in pool.values():
        L.sort(key=lambda c: c["_key"])
    size, reserve = cfg["list_size"], cfg["reserve"]
    kshare = {k: v / size for k, v in cfg["kinds"].items()}
    main_k = alloc(size, kshare, KINDS)
    res_k = alloc(reserve, kshare, KINDS)
    chosen, ids = [], set()
    cnt_c, cnt_r, fams = Counter(), Counter(), set()

    def ok(c, relaxed, total):
        if c["i"] in ids or (c["fam"] and c["fam"] in fams):
            return False
        if relaxed:
            return True
        if c["c"] and cnt_c[c["c"]] >= caps["per_country"]:
            return False
        if c["_reg"] and cnt_r[c["_reg"]] >= math.ceil(caps["per_region_share"] * total):
            return False
        return True

    def take(kind, bucket, n, relaxed, total, is_reserve):
        got = 0
        for c in pool[(kind, bucket)]:
            if got >= n:
                break
            if ok(c, relaxed, total):
                c["r"] = 1 if is_reserve else 0
                c["_relaxed"] = relaxed
                chosen.append(c)
                ids.add(c["i"])
                cnt_c[c["c"]] += 1
                cnt_r[c["_reg"]] += 1
                if c["fam"]:
                    fams.add(c["fam"])
                got += 1
        return got

    for is_reserve, targets, total in ((False, main_k, size), (True, res_k, size + reserve)):
        want = {k: targets[k] for k in KINDS}
        plan = {k: alloc(want[k], B["share"], order) for k in KINDS}
        short = Counter()
        for b in order:
            for k in KINDS:
                n = plan[k][b] + short[k]
                got = take(k, b, n, False, total, is_reserve)
                short[k] = n - got
        for relaxed in (False, True):
            for k in KINDS:
                for b in order:
                    left = want[k] - sum(1 for c in chosen if c["k"] == k and c["r"] == (1 if is_reserve else 0))
                    if left > 0:
                        take(k, b, left, relaxed, total, is_reserve)
    return chosen, pool, dropped


def write_index():
    OUT.mkdir(parents=True, exist_ok=True)
    months, proposed = [], {}
    for f in sorted(OUT.glob("20??-??.json")):
        L = json.load(open(f, encoding="utf-8"))
        months.append({"m": L["month"], "test": bool(L.get("test")), "n": sum(1 for i in L["items"] if not i.get("r")),
                       "reserve": sum(1 for i in L["items"] if i.get("r")), "built": L["built"]})
        if not L.get("test"):
            for it in L["items"]:
                if not it.get("r"):
                    proposed.setdefault(it["i"], []).append(L["month"])
    json.dump({"built": datetime.date.today().isoformat(), "months": months, "proposed": proposed}, open(OUT / "index.json", "w", encoding="utf-8"),
              ensure_ascii=False, separators=(",", ":"))
    return months


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--month", default="auto")
    ap.add_argument("--test", action="store_true", help="sample list")
    ap.add_argument("--force", action="store_true", help="overwrite a real list (never in the automatic run)")
    ap.add_argument("--reindex", action="store_true")
    a = ap.parse_args()
    cfg = yaml.safe_load(open(ROOT / "config" / "outreach.yaml", encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    if a.reindex:
        print("months:", [m["m"] for m in write_index()])
        return
    month = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m") if a.month == "auto" else a.month
    if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", month):
        sys.exit(f"Month must look like 2027-01, got: {month!r}")
    target = OUT / f"{month}.json"
    if target.exists() and not a.force:
        if not json.load(open(target, encoding="utf-8")).get("test"):   # a real list is frozen; a sample list is replaced
            print(f"{month}: the real list already exists, nothing written")
            write_index()
            return
    A = load_all(cfg)
    cands, skipped = candidates(cfg, A, month)
    chosen, pool, dropped = draw(cfg, cands, month, a.test)
    items = []
    for c in sorted(chosen, key=lambda c: (c["r"], KINDS.index(c["k"]), cfg["buckets"]["order"].index(c["b"]), -c["fit"])):
        it = {k: v for k, v in c.items() if not k.startswith("_") and v not in ("", [], None)}
        it.setdefault("r", 0)
        if c.get("_relaxed"):
            it["rx"] = 1
        items.append(it)
    poolinfo = {f"{k}/{b}": len(v) for (k, b), v in sorted(pool.items())}
    L = {"month": month, "test": bool(a.test), "built": datetime.date.today().isoformat(), "size": cfg["list_size"], "reserve": cfg["reserve"],
         "data": (A["site"].get("data_date") or A["site"].get("built") or ""), "pool": poolinfo, "items": items}
    json.dump(L, open(target, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    write_index()
    main_items = [i for i in items if not i["r"]]
    print(f"{month}{' (sample)' if a.test else ''}: {len(main_items)} + {len(items) - len(main_items)} reserve")
    print("  by kind:", dict(Counter(i["k"] for i in main_items)), " by group:", dict(Counter(i["b"] for i in main_items)))
    print("  countries:", len({i.get("c") for i in main_items}), " regions:", dict(Counter(i.get("rg", "").split(" · ")[0] for i in main_items)))
    print("  relaxed caps:", sum(1 for i in items if i.get("rx")), " pool:", poolinfo)
    print("  skipped:", dict(skipped.most_common(8)), " dropped:", dict(dropped))
    if len(main_items) < cfg["list_size"]:   # not enough candidates: the workflow fails and GitHub sends the owner a mail
        sys.exit(f"Only {len(main_items)} of {cfg['list_size']} partners found: check config/outreach.yaml (caps, hide rules) and the pool above")


if __name__ == "__main__":
    main()
