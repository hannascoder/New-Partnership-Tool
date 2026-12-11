"""Families of outlets (owner 11.12.2026): "PBS", "PBS Kids Pacific", "PBS Kids Mountain" ... belong together.

Called by site_data.py before the outlets are written. Sets o["gp"] (a short stable key like "pbs-usa") on every member of
a family and returns {key: {"n": family name, "c": country, "k": members}} (the page reads the names from config.json).
Settings and the reasoning: config/groups.yaml. Report for a human check: reports/groups.md.

Three ways to find a family (always inside ONE country, never across countries):
  1. the same website (registered domain), when the name carries the brand of the web address (pbs.org -> "pbs"),
     and the web address is not a platform that hosts many unrelated stations (pluto.tv, zeno.fm ...);
  2. the same first two meaningful words of the name (PBS Kids ..., Sky News ..., Al Jazeera ...); a station that is
     only the first word (PBS) joins them;
  3. a hand-made line in config/groups.yaml `manual`.
Families are joined when they share a station (union-find), so PBS (pbs.org) and PBS Kids (name) become one family."""
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]


def fold(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def toks(name):
    return re.findall(r"[a-z0-9]+", fold(name))


def regdom(url):
    h = re.sub(r"^https?://", "", (url or "").lower()).split("/")[0].split("?")[0]
    h = re.sub(r"^www\d?\.", "", h)
    p = h.split(".")
    return ".".join(p[-3:]) if len(p) >= 3 and p[-2] in ("co", "com", "ac", "edu", "org", "gov", "net") else ".".join(p[-2:])


def assign(out, write_report=True):
    cfg = yaml.safe_load(open(ROOT / "config" / "groups.yaml", encoding="utf-8")) or {}
    if not cfg.get("enabled", True):
        return {}
    n = len(out)
    for e in out:
        e.pop("gp", None)   # outlets carried over from the last update must not keep an old family
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(items):
        items = list(items)
        for b in items[1:]:
            ra, rb = find(items[0]), find(b)
            if ra != rb:
                parent[rb] = ra

    brands = defaultdict(set)   # root -> web-address brands of the families joined into it (rule 1)

    def union_guarded(items):
        """Rule 2 may join a name family to a web-address family, but never two web-address families with different brands
        (otherwise a shared word like "centro america" would chain Globo and an unrelated company into one family)."""
        roots = {find(i) for i in items}
        merged = set().union(*(brands[r] for r in roots))
        if len(merged) > 1:
            return False
        union(items)
        brands[find(next(iter(items)))] = merged
        return True

    generic = set(cfg.get("generic_words") or [])
    blocked = set(cfg.get("platform_domains") or []) | set(cfg.get("never_group_domains") or [])
    T = [toks(e["n"]) for e in out]
    def meaningful(tk):
        m = [t for t in tk if t not in generic]
        while m and m[0].isdigit():      # "100.1 W Radio": the dial position is not part of the name
            m = m[1:]
        return m
    M = [meaningful(tk) for tk in T]   # the meaningful words of each name
    D = [regdom(e.get("w")) if e.get("w") else "" for e in out]
    reasons = []                                             # (outlet index, how it was found) for the report
    rejected = []                                            # (country, domain, size, reason) for the report

    def is_blocked(d):
        return d in blocked or any(d.endswith("." + b) for b in blocked)

    # rule 1: same website + same country + the name carries the brand of the address
    by = defaultdict(list)
    for i, e in enumerate(out):
        d = D[i]
        if d and "." in d and not is_blocked(d):
            by[(e.get("c"), d)].append(i)
    share, minb = cfg.get("brand_share", 0.4), cfg.get("min_brand_length", 3)
    for (c, d), L in by.items():
        if len(L) < 2:
            continue
        brand = re.sub(r"[^a-z0-9]", "", d.split(".")[0])
        if len(brand) < minb:
            continue
        hit = [i for i in L if brand in "".join(T[i])]
        fam = L if len(hit) >= share * len(L) else hit
        if len(fam) >= 2:
            union(fam); brands[find(fam[0])].add(brand); reasons.append((fam[0], "website: " + d))
        elif len(L) >= 5:
            rejected.append((c, d, len(L), "the names do not carry the brand \"%s\"" % brand))

    # rule 2: the first two meaningful words are the same, same country (PBS Kids ...)
    maxf, maxn = cfg.get("max_first_word_frequency", 150), cfg.get("max_name_family", 60)
    first = Counter(m[0] for m in M if m)
    bykey, singles = defaultdict(list), defaultdict(list)
    for i, e in enumerate(out):
        m = M[i]
        if not m or len(m[0]) < 3 or m[0].isdigit() or first[m[0]] > maxf:
            continue
        if len(m) == 1:
            singles[(e.get("c"), m[0])].append(i)
        else:
            bykey[(e.get("c"), m[0], m[1])].append(i)
    for (c, w1, w2), L in bykey.items():
        same_site = len({D[i] for i in L if D[i]}) == 1 and sum(1 for i in L if D[i]) >= 2
        if 2 <= len(L) <= maxn and (len(L) >= 3 or same_site):   # two names alone are too thin ("Prince George Journal" / "Prince George's Post")
            parent_ = singles.get((c, w1), [])
            if union_guarded(L + (parent_ if len(parent_) == 1 else [])):
                reasons.append((L[0], "name: %s %s" % (w1, w2)))

    # rule 3: by hand
    forced = {}
    for m in cfg.get("manual") or []:
        w = fold(m["name"]).split()[0]
        dc, di = (m.get("domain_contains") or "").lower(), (m.get("domain_is") or "").lower()
        L = [i for i, e in enumerate(out) if e.get("c") == m["country"] and ((dc and dc in D[i].replace(".", "")) or (di and D[i] == di) or (not di and M[i] and M[i][0] == w))]
        if len(L) >= 2:
            union(L); forced[find(L[0])] = m["name"]; reasons.append((L[0], "by hand"))

    comps = defaultdict(list)
    for i in range(n):
        comps[find(i)].append(i)
    maxfam = cfg.get("max_family", 400)
    groups, used = {}, {}
    for root, L in sorted(comps.items(), key=lambda kv: -len(kv[1])):
        if len(L) < 2:
            continue
        if len(L) > maxfam:
            rejected.append((out[L[0]].get("c"), D[L[0]] or out[L[0]]["n"], len(L), "more than %d stations: probably a platform" % maxfam))
            continue
        if len({fold(out[i]["n"]) for i in L}) < 2:
            continue   # ten outlets that are all called "The Times" are not one family
        # name = the longest run of words that at least half of the members start with, else the web address
        name = next((v for k, v in forced.items() if find(k) == find(root)), None)
        if not name:
            best = None
            for k in range(1, 5):
                pref = Counter(tuple(M[i][:k]) for i in L if len(M[i]) >= k)
                if not pref:
                    break
                p, cnt = pref.most_common(1)[0]
                if cnt >= 0.5 * len(L):
                    best = p
                else:
                    break
            if best:
                src = next(i for i in L if tuple(M[i][:len(best)]) == best)
                words = [w for w in re.findall(r"[^\W_]+", out[src]["n"]) if fold(w) not in generic and re.fullmatch(r"[a-z0-9]+", fold(w) or "-")]
                while words and words[0].isdigit():
                    words = words[1:]
                name = " ".join(words[:len(best)]) or None
            if not name:
                dom = Counter(D[i] for i in L if D[i]).most_common(1)
                if dom:
                    b = dom[0][0].split(".")[0]
                    name = b.upper() if len(b) <= 4 else b.capitalize()
                else:
                    name = min((out[i]["n"] for i in L), key=len)
        c = out[L[0]].get("c") or ""
        slug = (re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-") or "family") + "-" + c.lower()
        if slug in used and used[slug] != root:
            k = 2
            while "%s-%d" % (slug, k) in used:
                k += 1
            slug = "%s-%d" % (slug, k)
        used[slug] = root
        groups[slug] = {"n": name, "c": c, "k": len(L)}
        for i in L:
            out[i]["gp"] = slug
    if write_report:
        found = defaultdict(list)
        for i, text in reasons:
            r = find(i)
            if text not in found[r]:
                found[r].append(text)
        slug_root = {sl: r for sl, r in used.items()}
        lines = ["# Families of outlets (config/groups.yaml, pipeline/build/groups.py)", "",
                 f"{len(groups)} families with {sum(g['k'] for g in groups.values())} of {n} outlets. A family = outlets of ONE country that belong together; every outlet keeps its own card.", "",
                 "## The 60 biggest families", "", "| Family | Country | Outlets | Found by | Examples |", "|---|---|---|---|---|"]
        members = defaultdict(list)
        for e in out:
            if e.get("gp"):
                members[e["gp"]].append(e["n"])
        for slug, g in sorted(groups.items(), key=lambda kv: -kv[1]["k"])[:60]:
            lines.append("| %s | %s | %d | %s | %s |" % (g["n"].replace("|", "/"), g["c"], g["k"], "; ".join(found[find(slug_root[slug])][:3]), "; ".join(x[:30].replace("|", "/") for x in members[slug][:4])))
        lines += ["", "## Smallest sample (random-looking families of 2-3, for a quick check)", "", "| Family | Country | Examples |", "|---|---|---|"]
        small = [(s, g) for s, g in sorted(groups.items()) if g["k"] <= 3]
        for slug, g in small[:: max(1, len(small) // 40)][:40]:
            lines.append("| %s | %s | %s |" % (g["n"].replace("|", "/"), g["c"], "; ".join(x[:30].replace("|", "/") for x in members[slug])))
        lines += ["", "## Same website, but NOT made a family", "", "| Country | Web address | Outlets | Why |", "|---|---|---|---|"]
        for c, d, k, r in sorted(rejected, key=lambda x: -x[2])[:40]:
            lines.append(f"| {c} | {d} | {k} | {r} |")
        (ROOT / "reports").mkdir(exist_ok=True)
        (ROOT / "reports" / "groups.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return groups


if __name__ == "__main__":   # test run on the current site data (does not write anything but the report)
    import json
    outlets = []
    for f in sorted((ROOT / "site" / "data").glob("outlets-*.json")):
        outlets += json.load(open(f, encoding="utf-8"))
    g = assign(outlets)
    print(len(g), "families,", sum(x["k"] for x in g.values()), "outlets")
