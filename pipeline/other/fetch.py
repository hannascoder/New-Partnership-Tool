"""Potential partners outside media and NGOs: download the open sources (owner 08.12.2026).

Runs in GitHub Actions (.github/workflows/other-partners.yml): Wikidata is not reachable from the cloud session.
Writes raw/other/*.json (small, committed so the build can be repeated):
  openflights.json   airlines (OpenFlights, open data): name, IATA, country, active
  hipo.json          universities (Hipo world list): name, country code, domains, web pages
  wd_airlines.json   Wikidata airlines with an IATA code: iata, website, country, dissolved
  wd_universities.json  Wikidata universities with number of students: name, website, country, students
  wd_hotels.json / wd_rail.json  Wikidata hotel chains / railway companies: name, website, country, sitelinks
"""
import csv
import io
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
from common import ROOT, get  # noqa: E402

OUT = ROOT / "raw" / "other"
OPENFLIGHTS = "https://raw.githubusercontent.com/jpatokal/openflights/master/data/airlines.dat"
HIPO = "https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json"
SPARQL = "https://query.wikidata.org/sparql"

Q_AIRLINES = """
SELECT ?item ?itemLabel ?iata ?web ?iso3 ?end WHERE {
  ?item wdt:P31/wdt:P279* wd:Q46970 ; wdt:P229 ?iata .
  OPTIONAL { ?item wdt:P856 ?web }
  OPTIONAL { ?item wdt:P17 ?c . ?c wdt:P298 ?iso3 }
  OPTIONAL { ?item wdt:P576 ?end }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
}"""
Q_UNIVERSITIES = """
SELECT ?item ?itemLabel ?web ?iso3 ?students ?end WHERE {
  ?item wdt:P31/wdt:P279* wd:Q3918 ; wdt:P2196 ?students .
  OPTIONAL { ?item wdt:P856 ?web }
  OPTIONAL { ?item wdt:P17 ?c . ?c wdt:P298 ?iso3 }
  OPTIONAL { ?item wdt:P576 ?end }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
}"""

def q_class(labels):
    """Wikidata items that are an instance of a class with one of these English labels (or of a direct subclass).
    Searched by label so a wrong Q-number cannot break it; most-linked items first (sitelinks = how well known)."""
    vals = " ".join(f'"{l}"@en' for l in labels)
    return """
SELECT ?item ?itemLabel ?web ?iso3 ?end ?sl WHERE {
  VALUES ?cl { %s }
  ?cls rdfs:label ?cl .
  ?item wdt:P31/wdt:P279? ?cls ; wikibase:sitelinks ?sl .
  FILTER(?sl >= 5)
  OPTIONAL { ?item wdt:P856 ?web }
  OPTIONAL { ?item wdt:P17 ?c . ?c wdt:P298 ?iso3 }
  OPTIONAL { ?item wdt:P576 ?end }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
}""" % vals


def sparql(q):
    rows = json.loads(get(SPARQL, {"query": q, "format": "json"}, accept="application/sparql-results+json", timeout=300, tries=3))["results"]["bindings"]
    return [{k: v["value"] for k, v in r.items()} for r in rows]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for r in csv.reader(io.StringIO(get(OPENFLIGHTS, accept="text/plain"))):
        if len(r) >= 8:
            rows.append({"name": r[1], "iata": r[3], "icao": r[4], "country": r[6], "active": r[7]})
    (OUT / "openflights.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print("openflights", len(rows))
    hipo = json.loads(get(HIPO))
    (OUT / "hipo.json").write_text(json.dumps([{"name": u["name"], "cc": u.get("alpha_two_code"), "domains": u.get("domains", []), "pages": u.get("web_pages", [])} for u in hipo], ensure_ascii=False), encoding="utf-8")
    print("hipo", len(hipo))
    import yaml
    classes = yaml.safe_load(open(ROOT / "config" / "other_partners.yaml", encoding="utf-8"))["classes"]
    jobs = [("wd_airlines", Q_AIRLINES), ("wd_universities", Q_UNIVERSITIES)] + [("wd_" + c["key"], q_class(c["labels"])) for c in classes]
    for name, q in jobs:
        try:
            res = sparql(q)
        except Exception as e:   # one failing class must not stop the others
            print(name, "FAILED:", type(e).__name__); continue
        (OUT / (name + ".json")).write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
        print(name, len(res))


if __name__ == "__main__":
    main()
