"""One-off probe (owner, 01.12.2026): can the free GDELT bulk files (GKG, every 15 minutes) help the tool?

    python pipeline/validate/probe_gdelt_gkg.py [days]        (default 7 days, all 96 files per day)

Nothing in the tool is changed. It only reads site/data/*.json and prints a report (also to
$GITHUB_STEP_SUMMARY). Run by .github/workflows/probe-gdelt-gkg.yml.

Questions the report answers:
  1. Access: can the files be downloaded, how big, how many articles / web domains per day?
  2. ACTIVITY: how many outlets does the tool show as "no recent article found" / "did not answer" /
     without a date, although GDELT saw an article of theirs in the last days?
     (A hit is PROOF of activity. A miss proves nothing: GDELT does not see every outlet.)
  3. Coverage: which share of the tool's outlets (by group, region) appears at all?
  4. Topics: do GDELT's theme labels agree with the tool's topics?
  5. NGOs: how many NGO names appear in the news, and which are named most?
  6. Gaps: domains with many articles that the tool does not know.
"""
import collections
import concurrent.futures as cf
import datetime as dt
import glob
import io
import json
import os
import re
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UA = "UN-Partner-Finder/0.1 (internal research tool; github.com/hannascoder)"
DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 7
OUT = []


def say(*a):
    line = " ".join(str(x) for x in a)
    print(line, flush=True)
    OUT.append(line)


def dom(u):
    u = re.sub(r"^[a-z]+://", "", str(u or "").lower()).split("/")[0].split("?")[0].split(":")[0]
    return u[4:] if u.startswith("www.") else u


def is_domain(d):
    return bool(re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", d))


# ------------------------------------------------------------------ the tool's own data
cfg = json.load(open(ROOT / "site/data/config.json", encoding="utf-8"))
built = dt.date.fromisoformat(cfg["built"][:10])
active_since = (built - dt.timedelta(days=30 * cfg.get("active_months", 3))).isoformat()
region_of = {c["iso3"]: c["region"] for c in cfg["countries"]}
outlets = []
for f in sorted(glob.glob(str(ROOT / "site/data/outlets-*.json"))):
    outlets += json.load(open(f, encoding="utf-8"))
ngos = []
for f in sorted(glob.glob(str(ROOT / "site/data/ngos-*.json"))):
    ngos += json.load(open(f, encoding="utf-8"))

dom_out = collections.defaultdict(list)  # domain -> outlet indexes
for i, o in enumerate(outlets):
    ds = {dom(o.get("w"))} | {dom(a) for a in (o.get("a") or [])}
    for d in ds:
        if is_domain(d):
            dom_out[d].append(i)
shared = {d for d, v in dom_out.items() if len(v) > 3}  # blogspot.com, wordpress.com ... are not one outlet
for d in shared:
    del dom_out[d]
say(f"Tool: {len(outlets):,} outlets, {sum(1 for o in outlets if o.get('w')):,} with a website, "
    f"{len(dom_out):,} usable web domains ({len(shared)} shared hosts left out); {len(ngos):,} NGOs. "
    f"'Recent' = last article on or after {active_since}.")

cache = {}


def outlets_of(d):
    """domain of an article -> outlet indexes (exact, then without leading parts: news.x.com -> x.com)"""
    if d in cache:
        return cache[d]
    p, res = d.split("."), []
    while len(p) >= 2:
        if ".".join(p) in dom_out:
            res = dom_out[".".join(p)]
            break
        p.pop(0)
    cache[d] = res
    return res


norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
ngo_by_norm = {}
for g in ngos:
    n = norm(g.get("n") or "")
    if len(n) >= 6:
        ngo_by_norm.setdefault(n, g)

# ------------------------------------------------------------------ download and read the GKG files
BASES = ["https://data.gdeltproject.org/gdeltv2/", "http://data.gdeltproject.org/gdeltv2/"]


def fetch(ts):
    for base in BASES:
        for attempt in range(3):
            try:
                req = urllib.request.Request(f"{base}{ts}.gkg.csv.zip", headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=120) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    return None
            except Exception:
                time.sleep(2 * (attempt + 1))
    return None


def work(ts):
    raw = fetch(ts)
    if raw is None:
        return ts, None
    domains = collections.Counter()
    last = {}
    themes = collections.defaultdict(collections.Counter)
    orgs = collections.Counter()
    n = 0
    try:
        z = zipfile.ZipFile(io.BytesIO(raw))
        data = z.read(z.namelist()[0]).decode("utf-8", "replace")
    except Exception:
        return ts, None
    sample = None
    for line in data.split("\n"):
        f = line.split("\t")
        if len(f) < 15:
            continue
        n += 1
        if sample is None:
            sample = f
        d = dom(f[3])
        if not d:
            continue
        domains[d] += 1
        day = f[1][:8]
        if day > last.get(d, ""):
            last[d] = day
        if outlets_of(d):
            t = themes[d]
            for th in set(x for x in f[7].split(";") if x):
                t[th] += 1
        for name in set(x.strip() for x in f[13].split(";") if x.strip()):
            k = norm(name)
            if k in ngo_by_norm:
                orgs[k] += 1
    return ts, dict(domains=domains, last=last, themes=themes, orgs=orgs, n=n, size=len(raw), sample=sample)


today = dt.datetime.now(dt.timezone.utc).date()
stamps = []
for back in range(1, DAYS + 1):
    day = today - dt.timedelta(days=back)
    for h in range(24):
        for m in (0, 15, 30, 45):
            stamps.append(f"{day:%Y%m%d}{h:02d}{m:02d}00")
say(f"Downloading {len(stamps)} files ({DAYS} full days) ...")
t0 = time.time()
dom_n = collections.Counter()
dom_last = {}
dom_themes = collections.defaultdict(collections.Counter)
org_n = collections.Counter()
ok = missing = records = nbytes = 0
per_day = collections.defaultdict(lambda: [0, set()])
sample_row = None
with cf.ThreadPoolExecutor(8) as pool:
    for k, (ts, res) in enumerate(pool.map(work, stamps), 1):
        if res is None:
            missing += 1
        else:
            ok += 1
            records += res["n"]
            nbytes += res["size"]
            dom_n.update(res["domains"])
            for d, day in res["last"].items():
                if day > dom_last.get(d, ""):
                    dom_last[d] = day
            for d, c in res["themes"].items():
                dom_themes[d].update(c)
            org_n.update(res["orgs"])
            per_day[ts[:8]][0] += res["n"]
            per_day[ts[:8]][1].update(res["domains"].keys())
            sample_row = sample_row or res["sample"]
        if k % 96 == 0:
            say(f"  {k}/{len(stamps)} files, {time.time() - t0:.0f} s")

say("")
say("## 1. Access")
say(f"- Files read: {ok} of {len(stamps)} ({missing} missing). Downloaded {nbytes / 1e6:.0f} MB in {time.time() - t0:.0f} s.")
say(f"- Articles: {records:,}; different web domains: {len(dom_n):,}.")
for day in sorted(per_day):
    say(f"  - {day}: {per_day[day][0]:,} articles, {len(per_day[day][1]):,} domains")
if sample_row:
    say("- Column check (first record): " + " | ".join(f"{i}:{(sample_row[i] or '-')[:28]}" for i in (1, 3, 4, 7, 13)))

# ------------------------------------------------------------------ outlet level
seen = {}  # outlet index -> [articles, last day]
for d, c in dom_n.items():
    for i in outlets_of(d):
        e = seen.setdefault(i, [0, ""])
        e[0] += c
        e[1] = max(e[1], dom_last.get(d, ""))
fmt = lambda s: f"{s[:4]}-{s[4:6]}-{s[6:8]}" if s else ""


def group(o):
    if not o.get("w"):
        return "no website known"
    if o.get("lp"):
        return "date known, RECENT" if o["lp"] >= active_since else "date known, OLD (card says 'no recent article found')"
    return "no article date known"


tab = collections.defaultdict(lambda: [0, 0])
for i, o in enumerate(outlets):
    g = group(o)
    tab[g][0] += 1
    tab[g][1] += i in seen
    if o.get("wd"):
        tab["website did not answer at the last check"][0] += 1
        tab["website did not answer at the last check"][1] += i in seen
say("")
say(f"## 2. Activity and coverage: outlets seen in GDELT during the last {DAYS} days")
say("| Group (tool) | Outlets | Seen in GDELT | Share |")
say("|---|---|---|---|")
for g, (n, s) in sorted(tab.items()):
    say(f"| {g} | {n:,} | {s:,} | {100 * s / max(1, n):.1f} % |")
say(f"| **all with a website** | {sum(1 for o in outlets if o.get('w')):,} | {sum(1 for i, o in enumerate(outlets) if o.get('w') and i in seen):,} | "
    f"{100 * sum(1 for i, o in enumerate(outlets) if o.get('w') and i in seen) / max(1, sum(1 for o in outlets if o.get('w'))):.1f} % |")
say("")
say("Meaning: every 'seen' outlet in the OLD, 'did not answer' and 'no date' rows is an outlet that is shown as "
    "possibly inactive (or with no information) although it published in the last days.")

say("")
say("### By region (outlets with a website)")
say("| Region | Outlets | Seen | Share |")
say("|---|---|---|---|")
rg = collections.defaultdict(lambda: [0, 0])
for i, o in enumerate(outlets):
    if o.get("w"):
        r = region_of.get(o.get("c"), "other")
        rg[r][0] += 1
        rg[r][1] += i in seen
for r, (n, s) in sorted(rg.items()):
    say(f"| {r} | {n:,} | {s:,} | {100 * s / max(1, n):.1f} % |")

say("")
say("### Examples: shown as OLD / not answering / no date, but seen in GDELT (check a few by hand)")
rows = [(seen[i][0], i) for i, o in enumerate(outlets) if i in seen and (group(o).startswith("date known, OLD") or o.get("wd"))]
for n, i in sorted(rows, reverse=True)[:25]:
    o = outlets[i]
    say(f"- {o['n'][:50]} ({o.get('c')}) {o.get('w', '')[:45]}: card date {o.get('lp') or '-'}"
        f"{', website did not answer' if o.get('wd') else ''}; GDELT {n} articles, latest {fmt(seen[i][1])}")

# ------------------------------------------------------------------ topics
PATTERNS = {
    "climate": r"CLIMATE|^ENV_(GREEN|CARBON|EMISSION|OIL|COAL|SOLAR|WIND|NUCLEAR)",
    "health": r"^(HEALTH|MEDICAL|DISEASE|WB_\d+_HEALTH)",
    "education": r"EDUCATION",
    "conflict_security": r"^(ARMEDCONFLICT|MILITARY|TERROR|REBELS|WB_\d+_.*CONFLICT)",
    "migration": r"REFUGEE|IMMIGRATION|DISPLACEMENT",
    "hunger_food": r"FOOD_SECURITY|FAMINE|HUNGER",
    "disasters": r"NATURAL_DISASTER|^DISASTER|FLOOD|EARTHQUAKE",
    "elections": r"ELECTION",
    "gender_equality": r"GENDER|WOMEN",
    "sports": r"^SPORT",
}
pat = {k: re.compile(v) for k, v in PATTERNS.items()}
allth = collections.Counter()
for d, t in dom_themes.items():
    allth.update(t)
say("")
say("## 3. Topics (GDELT theme labels versus the tool's topics)")
say("Most frequent GDELT themes on outlets of the tool: " + ", ".join(f"{k} ({v:,})" for k, v in allth.most_common(25)))
say("")
say("For outlets with at least 20 articles in the sample. 'GDELT says' = at least 10 % of the outlet's articles carry a matching theme.")
say("| Topic | Outlets GDELT says | ...of them the tool has the topic | tool has it as Specialist/Section but GDELT says 0 % |")
say("|---|---|---|---|")
ex_gap, ex_wrong = {}, {}
for tid, rx in pat.items():
    says = has = wrong = 0
    for i, (n, last) in seen.items():
        if n < 20:
            continue
        o = outlets[i]
        # themes of this outlet: sum over its domains
        ths = collections.Counter()
        for d in {dom(o.get("w"))} | {dom(a) for a in (o.get("a") or [])}:
            ths.update(dom_themes.get(d, {}))
        tool = {e[0]: e[1] for e in (o.get("tp") or [])}
        # an article may carry several matching themes; use the largest single theme as the article count
        top = max([c for k, c in ths.items() if rx.search(k)] or [0])
        if top / n >= 0.10:
            says += 1
            if tid in tool:
                has += 1
            else:
                ex_gap.setdefault(tid, []).append((n, o["n"]))
        elif top == 0 and tool.get(tid) in (1, 2):
            wrong += 1
            ex_wrong.setdefault(tid, []).append((n, o["n"], tool.get(tid)))
    say(f"| {tid} | {says:,} | {has:,} ({100 * has / max(1, says):.0f} %) | {wrong:,} |")
say("")
say("Examples where GDELT sees the topic but the tool does not have it: " + "; ".join(
    f"{t}: " + ", ".join(x[1][:30] for x in sorted(v, reverse=True)[:3]) for t, v in ex_gap.items()))
say("Examples where the tool says Specialist/Section but GDELT sees no such article: " + "; ".join(
    f"{t}: " + ", ".join(x[1][:30] for x in sorted(v, reverse=True)[:3]) for t, v in ex_wrong.items()))

# ------------------------------------------------------------------ NGOs
say("")
say("## 4. NGOs named in the news (exact name match, names of 6+ letters)")
say(f"- NGO names tested: {len(ngo_by_norm):,}; found at least once: {len(org_n):,}")
say("- Most named: " + ", ".join(f"{ngo_by_norm[k]['n'][:35]} ({c})" for k, c in org_n.most_common(15)))
rare = [k for k, c in org_n.items() if c <= 2][:12]
say("- Named only once or twice (check for wrong matches by eye): " + ", ".join(ngo_by_norm[k]["n"][:35] for k in rare))

# ------------------------------------------------------------------ gaps
say("")
say("## 5. Web domains with many articles that the tool does not know")
unknown = [(c, d) for d, c in dom_n.items() if not outlets_of(d) and d not in shared and is_domain(d)]
say(f"- Unknown domains: {len(unknown):,} of {len(dom_n):,}; with at least 20 articles in {DAYS} days: {sum(1 for c, d in unknown if c >= 20):,}")
say("- Top 30: " + ", ".join(f"{d} ({c})" for c, d in sorted(unknown, reverse=True)[:30]))

summary = os.environ.get("GITHUB_STEP_SUMMARY")
if summary:
    with open(summary, "a", encoding="utf-8") as fh:
        fh.write("\n".join(OUT) + "\n")
