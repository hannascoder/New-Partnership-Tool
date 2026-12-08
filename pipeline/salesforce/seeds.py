"""Websites found by hand-guided web search for the Salesforce-only entries (owner 08.12.2026).

Why: the offline sources know ~10 % of these entries; a paid or card-based search API is not allowed (UN).
Claude sessions search the web entry by entry, check that the site really is the entry (same name, same country)
and write the result to site/data/partners-seeds.enc.json (encrypted). enrich.py then reads these websites with the
normal website check (e-mail, contact, topics ...) and confirms them once more.

  SF_PASSPHRASE=... python pipeline/salesforce/seeds.py batches <out_dir> [size]   # work lists for the search sessions
  SF_PASSPHRASE=... python pipeline/salesforce/seeds.py merge <results_dir>         # add their answers to the encrypted file
  SF_PASSPHRASE=... python pipeline/salesforce/seeds.py status

A result file is a JSON list of {"id", "url" (or null), "confidence": "certain" | "probable" | "none", "evidence": short text}.
Only "certain" and "probable" are used. "none" is stored too so that nothing is searched twice.
"""
import json
import os
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build as sfbuild  # noqa: E402
import enrich  # noqa: E402

DATA = Path(__file__).resolve().parents[2] / "site" / "data"
SEEDS = DATA / "partners-seeds.enc.json"
PW = (os.environ.get("SF_PASSPHRASE") or "").strip()


def load_seeds():
    return enrich.decrypt(json.load(open(SEEDS)), PW)["s"] if SEEDS.exists() else {}


def save_seeds(s):
    SEEDS.write_text(json.dumps(sfbuild.encrypt({"s": s}, PW)), encoding="utf-8")


def status_rank(items, sf_status):
    return {"Current": 0, "Pending": 1, "Potential": 2, "Former": 3, "Lost": 4}.get(sf_status, 5)


def main():
    cmd = sys.argv[1]
    items = enrich.decrypt(json.load(open(DATA / "partners-extra.enc.json")), PW)["items"]
    flags = enrich.decrypt(json.load(open(DATA / "partners.enc.json")), PW)["p"]
    enr = enrich.decrypt(json.load(open(DATA / "partners-enrich.enc.json")), PW)["e"] if (DATA / "partners-enrich.enc.json").exists() else {}
    seeds = load_seeds()
    if cmd == "status":
        todo = [i for i in items if not enr.get(i["i"], {}).get("w") and i["i"] not in seeds]
        got = [v for v in seeds.values() if v.get("w")]
        print(f"{len(items)} entries; {sum(1 for i in items if enr.get(i['i'], {}).get('w'))} have a website from the offline steps; "
              f"seeds: {len(got)} websites, {len(seeds) - len(got)} searched without result; still to search: {len(todo)}")
        return
    if cmd == "batches":
        out, size = Path(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 20
        out.mkdir(parents=True, exist_ok=True)
        todo = [i for i in items if not enr.get(i["i"], {}).get("w") and i["i"] not in seeds]
        todo.sort(key=lambda i: (status_rank(items, flags.get(i["i"], ["?"])[0]), i["c"], i["n"]))
        names = enrich.csv.DictReader(open(enrich.ROOT / "config" / "countries.csv", encoding="utf-8"))
        cname = {r["iso3"]: r["name"] for r in names}
        n = 0
        for k in range(0, len(todo), size):
            rows = [{"id": i["i"], "name": i["n"], "country": cname.get(i["c"], i["c"]), "region": i.get("sfr", ""), "channels": i.get("ch", []),
                     "status": flags.get(i["i"], ["?"])[0]} for i in todo[k:k + size]]
            (out / f"batch_{k // size:03d}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
            n += 1
        print(n, "batches of", size, "->", out)
        return
    if cmd == "merge":
        valid = {i["i"] for i in items}
        added = skipped = 0
        for f in sorted(Path(sys.argv[2]).glob("result_*.json")):
            for r in json.load(open(f, encoding="utf-8")):
                if r.get("id") not in valid:
                    skipped += 1
                    continue
                if any(x in (r.get("evidence") or "").lower() for x in ("search failed", "not searched", "budget")):
                    skipped += 1  # not searched (tool failed / budget used up): must be searched again, so it is not stored
                    continue
                url = (r.get("url") or "").strip()
                if r.get("confidence") in ("certain", "probable") and url.startswith("http"):
                    seeds[r["id"]] = {"w": url, "q": r["confidence"], "d": date.today().isoformat(), "e": (r.get("evidence") or "")[:200]}
                    added += 1
                else:
                    seeds[r["id"]] = {"q": "none", "d": date.today().isoformat(), "e": (r.get("evidence") or "")[:200]}
        save_seeds(seeds)
        print("merged:", added, "websites,", skipped, "unknown ids skipped; total", len(seeds))


if __name__ == "__main__":
    main()
