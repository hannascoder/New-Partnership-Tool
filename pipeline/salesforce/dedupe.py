"""Duplicates between the Salesforce-only entries and the public lists (owner 10.12.2026: "ja, sichere automatisch zusammenlegen").

An entry that exists only in Salesforce (partners-extra.json) is merged into a public entry when ALL of this is true:
  - its website (from Salesforce or found by enrich.py) has the same registered domain as exactly ONE public entry of the same country (or an unknown country),
  - the names are alike (one name contains the other once spaces, "the", "radio", "tv", "fm" ... are removed, or the names are >= 0.85 alike),
  - the public entry has no Salesforce account yet.
Merged = the Salesforce status and details hang on the public entry; the Salesforce-only entry disappears.
Everything else with the same domain is NOT merged but listed in reports/salesforce_possible_duplicates.md for the owner to check.
The owner decides pairs on a yes / no page: config/salesforce_duplicate_decisions.csv ("yes" = merge into that public entry, "no" = never list again).

Run:  python pipeline/salesforce/dedupe.py        (also called at the end of build.py and by .github/workflows/salesforce-enrich.yml)
"""
import collections, csv, difflib, json, re, sys, unicodedata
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


DECISIONS = ROOT / "config" / "salesforce_duplicate_decisions.csv"
# When two Salesforce accounts end up on one public entry, the better status wins.
STATUS_ORDER = ["Current", "Lead", "Pending", "Former", "Lost", "Potential", "Never", "(no status)"]


def load_decisions():
    """{salesforce-only id: (yes|no, public id)} from config/salesforce_duplicate_decisions.csv (owner 11.12.2026)."""
    out = {}
    if DECISIONS.exists():
        for row in csv.DictReader(open(DECISIONS, encoding="utf-8")):
            if row.get("decision") in ("yes", "no"):
                out[row["sf_id"]] = (row["decision"], row.get("public_id", ""))
    return out


def status_rank(s):
    s = s or ""
    for i, k in enumerate(STATUS_ORDER):
        if s == k or s.startswith(k):
            return i
    return len(STATUS_ORDER)


def combine_status(a, b):
    """a, b = [status, Salesforce name, ...]. Returns (combined, swapped): the better status wins, both names are kept."""
    swap = status_rank(b[0]) < status_rank(a[0])
    best, other = (b, a) if swap else (a, b)
    names = [p for n in (best[1], other[1]) if n for p in n.split(" / ")]
    return [best[0], " / ".join(dict.fromkeys(names))], swap


def combine_details(a, b):
    """Details of two Salesforce accounts of the same organisation: a (better status) wins on single values, lists are joined."""
    r = dict(a)
    for k, v in b.items():
        if k not in r or r[k] in (None, "", [], {}):
            r[k] = v
        elif k in ("ty", "sv", "dm", "lg"):
            r[k] = list(dict.fromkeys(list(r[k]) + list(v)))
        elif k == "ct":
            seen = {(c.get("n"), c.get("e")) for c in r[k]}
            r[k] = list(r[k]) + [c for c in v if (c.get("n"), c.get("e")) not in seen]
        elif k == "act":
            x, y = r[k], v
            r[k] = {"n": x.get("n", 0) + y.get("n", 0), "first": min(x.get("first") or "9", y.get("first") or "9"),
                    "last": max(x.get("last") or "", y.get("last") or ""),
                    "subj": x.get("subj") if (x.get("last") or "") >= (y.get("last") or "") else y.get("subj")}
        elif k == "so":
            r[k] = {**v, **r[k]}
        elif k == "loa":
            r[k] = max(r[k], v)
        elif k == "ex":
            r[k] = max(r[k], v)
    return r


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
    by_id = {}
    for f in sorted(D.glob("outlets-*.json")) + sorted(D.glob("ngos-*.json")):
        for o in json.load(open(f, encoding="utf-8")):
            by_id[o["i"]] = o
    P = flags["p"]
    decisions = load_decisions()
    merged, listed = [], []
    n_yes = n_no = 0
    keep = []
    for it in extra["items"]:
        dec = decisions.get(it["i"])
        if dec and dec[0] == "yes" and dec[1] in by_id:
            merged.append((it, by_id[dec[1]])); n_yes += 1
            continue
        if dec and dec[0] == "no":
            n_no += 1
            keep.append(it); continue   # the owner said: not the same as any public entry -> never list it again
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
        src = P.pop(it["i"], None)
        if src is None:
            continue
        if o["i"] in P:   # several Salesforce accounts belong to ONE public entry: combine them
            P[o["i"]], swap = combine_status(P[o["i"]], src)
            if det:
                a, b = det["d"].get(o["i"]), det["d"].pop(it["i"], None)
                if a and b:
                    det["d"][o["i"]] = combine_details(b, a) if swap else combine_details(a, b)
                elif b:
                    det["d"][o["i"]] = b
        else:
            P[o["i"]] = src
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
                 "Merged this time: %d (of them %d by the owner's \"yes\", config/salesforce_duplicate_decisions.csv). Owner's \"no\" (never listed again): %d." % (len(merged), n_yes, n_no),
                 "To decide more pairs, use the review page (yes / no) and tell the Claude session.", "",
                 "| Salesforce-only entry | Public entry (same website) | Website |", "|---|---|---|"]
        for it, cands in sorted(listed, key=lambda x: x[0]["n"].lower()):
            lines.append("| %s | %s | %s |" % (it["n"].replace("|", "/"), "; ".join(c["n"].replace("|", "/") for c in cands[:4]) + (" …" if len(cands) > 4 else ""), dom(it.get("w") or "")))
        (ROOT / "reports").mkdir(exist_ok=True)
        (ROOT / "reports" / "salesforce_possible_duplicates.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(merged), len(listed)


if __name__ == "__main__":
    m, l = run()
    print("merged automatically:", m, "| listed for review:", l)
