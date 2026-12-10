"""Report: how many partners have a value for each filter, per group (owner 10.12.2026: "prüfe ob alle Partner den Filtern zugeordnet sind").
Writes reports/filter_coverage.md. "unknown" counts as NOT filled. Run by pipeline/run.sh after the website data is built."""
import collections, json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
D = ROOT / "site" / "data"


def load(name, default=None):
    f = D / name
    return json.load(open(f, encoding="utf-8")) if f.exists() else default


def main():
    cfg = load("config.json"); codes = cfg["codes"]
    media = [o for n in (1, 2, 3) for o in (load(f"outlets-{n}.json") or [])]
    ngos = load("ngos-1.json") or []
    P = (load("partners.json") or {"p": {}})["p"]
    extra = (load("partners-extra.json") or {"items": []})["items"]
    enr = (load("partners-enrich.json") or {"e": {}})["e"]
    for it in extra:
        for k, v in (enr.get(it["i"]) or {}).items():
            if v is None: it.pop(k, None)
            else: it[k] = v
    other = (load("partners-other.json") or {"items": []})["items"]
    newp = (load("partners-new.json") or {"items": []})["items"]
    groups = [("Media (public)", [o for o in media if o["i"] not in P]), ("Media (also in Salesforce)", [o for o in media if o["i"] in P]),
              ("Media (only in Salesforce)", [o for o in extra if not o.get("ng")]), ("NGOs (public)", [o for o in ngos if o["i"] not in P]),
              ("NGOs (also in Salesforce)", [o for o in ngos if o["i"] in P]), ("NGOs (only in Salesforce)", [o for o in extra if o.get("ng")]),
              ("Other partners (Salesforce)", other), ("Other partners (new potential)", newp)]
    def known_scope(o):
        s = o.get("sc")
        if not s: return False
        v = codes["sc"][s[0]] if isinstance(s[0], int) else s[0]
        return v != "unknown"
    def known_owner(o):
        s = o.get("ow")
        if not s: return False
        v = codes["ow"][s[0]] if isinstance(s[0], int) else s[0]
        return v != "unknown"
    cols = [("Country", lambda o: bool(o.get("c"))), ("Language", lambda o: bool(o.get("l"))), ("Channel", lambda o: bool(o.get("ch"))),
            ("Reach (not unknown)", known_scope), ("Ownership (not unknown)", known_owner), ("Topics", lambda o: bool(o.get("tp"))),
            ("Audience", lambda o: bool(o.get("au"))), ("UN profile", lambda o: bool(o.get("un"))), ("Website", lambda o: bool(o.get("w"))),
            ("E-mail or contact page", lambda o: bool(o.get("em") or o.get("cp"))), ("UN status (NGO)", lambda o: bool(o.get("us"))),
            ("Type of work (NGO)", lambda o: bool(o.get("nt")))]
    lines = ["# Filter coverage: how many partners have a value for each filter", "",
             "Share of partners with a value (\"unknown\" does not count). Audience and UN profile are strict (evidence only), so low numbers there are expected.",
             "Salesforce facts (UN profile) are added in the browser and are not in these numbers.", "",
             "| Group | Partners | " + " | ".join(c[0] for c in cols) + " |", "|---|---|" + "---|" * len(cols)]
    for name, lst in groups:
        n = len(lst) or 1
        lines.append(f"| {name} | {len(lst):,} | " + " | ".join(f"{100 * sum(1 for o in lst if f(o)) // n} %" for _, f in cols) + " |")
    (ROOT / "reports" / "filter_coverage.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("filter coverage written: reports/filter_coverage.md")


if __name__ == "__main__":
    main()
