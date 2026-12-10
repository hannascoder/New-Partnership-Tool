"""Duplicates between the Salesforce-only entries and the public lists (owner 10.12.2026: "ja, sichere automatisch zusammenlegen").

An entry that exists only in Salesforce (partners-extra.json) is merged into a public entry when ALL of this is true:
  - its website (from Salesforce or found by enrich.py) has the same registered domain as exactly ONE public entry of the same country (or an unknown country),
  - the names are alike (one name contains the other once spaces, "the", "radio", "tv", "fm" ... are removed, or the names are >= 0.85 alike),
  - the public entry has no Salesforce account yet.
Merged = the Salesforce status and details hang on the public entry; the Salesforce-only entry disappears.
Everything else with the same domain is NOT merged but listed in reports/salesforce_possible_duplicates.md for the owner to check.

Run:  python pipeline/salesforce/dedupe.py        (also called at the end of build.py and by .github/workflows/salesforce-enrich.yml)
"""
import collections, difflib, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "site" / "data"
SHARED = {"blogspot.com", "wordpress.com", "wixsite.com", "weebly.com", "facebook.com", "youtube.com", "google.com", "linktr.ee", "tumblr.com", "medium.com", "instagram.com", "twitter.com", "x.com", "k12.in.us"}
STOP = {"the", "radio", "radios", "tv", "fm", "am", "online", "live", "de", "la", "el", "le", "les", "of", "and", "y", "et", "com", "www", "net", "org"}


def dom(u):
    h = re.sub(r"^https?://", "", (u or "").lower()).split("/")[0].split("?")[0]
    h = re.sub(r"^www\d?\.", "", h)
    p = h.split(".")
    return ".".join(p[-3:]) if len(p) >= 3 and p[-2] in ("co", "com", "ac", "edu", "org", "gov", "net") else ".".join(p[-2:])


def compact(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    words = [w for w in re.split(r"[^a-z0-9]+", s) if w and w not in STOP]
    return "".join(words)


def alike(a, b):
    x, y = compact(a), compact(b)
    if not x or not y:
        return False
    if len(min(x, y, key=len)) >= 5 and (x in y or y in x):
        return True
    return difflib.SequenceMatcher(None, x, y).ratio() >= 0.85


def load(name, default=None):
    f = D / name
    return json.load(open(f, encoding="utf-8")) if f.exists() else default


def run(write=True):
    flags = load("partners.json")
    extra = load("partners-extra.json")
    enr = (load("partners-enrich.json") or {}).get("e", {})
    det = load("sf-details.json")
    seeds = load("partners-seeds.json")
    pub = collections.defaultdict(list)
    for f in sorted(D.glob("outlets-*.json")) + sorted(D.glob("ngos-*.json")):
        for o in json.load(open(f, encoding="utf-8")):
            if o.get("w"):
                pub[dom(o["w"])].append(o)
    P = flags["p"]
    merged, listed = [], []
    keep = []
    for it in extra["items"]:
        w = (enr.get(it["i"]) or {}).get("w") or it.get("w") or ((det or {}).get("d", {}).get(it["i"]) or {}).get("w")
        d = dom(w) if w else ""
        if not d or "." not in d or d in SHARED:
            keep.append(it); continue
        cands = [o for o in pub.get(d, []) if (not it.get("c")) or not o.get("c") or o["c"] == it["c"]]
        free = [o for o in cands if o["i"] not in P]
        if len(cands) == 1 and len(free) == 1 and alike(it["n"], free[0]["n"]):
            merged.append((it, free[0]))
        else:
            if cands:
                listed.append((it, cands))
            keep.append(it)
    for it, o in merged:
        P[o["i"]] = P.pop(it["i"])
        P[o["i"]][2:] = []   # keep the public name
        if det and it["i"] in det["d"]:
            det["d"][o["i"]] = det["d"].pop(it["i"])
        if seeds:
            seeds["s"].pop(it["i"], None)
    extra["items"] = keep
    if write:
        json.dump(flags, open(D / "partners.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        json.dump(extra, open(D / "partners-extra.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if det:
            json.dump(det, open(D / "sf-details.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        if seeds:
            json.dump(seeds, open(D / "partners-seeds.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        lines = ["# Salesforce-only entries that may be the same organisation as a public entry", "",
                 "Same website domain, but the names or the number of candidates were not clear enough to merge automatically (pipeline/salesforce/dedupe.py).",
                 "Merged automatically this time: %d. To merge one by hand, tell the Claude session the pair." % len(merged), "",
                 "| Salesforce-only entry | Public entry (same website) | Website |", "|---|---|---|"]
        for it, cands in sorted(listed, key=lambda x: x[0]["n"].lower()):
            lines.append("| %s | %s | %s |" % (it["n"].replace("|", "/"), "; ".join(c["n"].replace("|", "/") for c in cands[:4]) + (" …" if len(cands) > 4 else ""), dom(it.get("w") or "")))
        (ROOT / "reports").mkdir(exist_ok=True)
        (ROOT / "reports" / "salesforce_possible_duplicates.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(merged), len(listed)


if __name__ == "__main__":
    m, l = run()
    print("merged automatically:", m, "| listed for review:", l)
