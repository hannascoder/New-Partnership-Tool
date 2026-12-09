"""Salesforce data export (the ZIP "WE_..." from Setup > Data Export) -> details for the website (owner 09.12.2026).

Read by pipeline/salesforce/build.py (option --export <folder with the CSV files>). Nothing here is written to the
repository directly. The owner decided (09.12.2026) that organisation data, contact persons and the history summary
are PUBLIC in the repository (site/data/sf-details.json); free-text fields (notes, task descriptions, account
descriptions) are NOT taken over, and contacts who opted out of e-mail get no e-mail address.

The export is Windows-1252 (characters outside it are "?"), so the account NAME is taken from the report, not from the export.
Per account (key letters are kept short, the file is loaded on every page):
  w website, ph phone, ci city, ge generic e-mail, ty account types (Radio, TV ...), sv UN products they use, dm how they get content,
  lg languages (ISO 639-3), so social links, fo followers, au audience size, loa letter of agreement 1/0, sg signed on, ex expires on,
  ct contact persons [{n name, t title, e e-mail, p phone, s status}], act {n tasks, first, last, subj last subject}, opp [stage, close date]
"""
import csv
import io
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

csv.field_size_limit(10**9)
ROOT = Path(__file__).resolve().parents[2]

LANG_ALIAS = {"bangla": "ben", "french/creole": "fra", "kiswahili": "swa"}
CHANNEL = {"Radio": "radio", "TV": "tv", "Digital News": "website", "VOD": "website", "CSP": "website"}


def read(path):
    out = []
    for ln in Path(path).read_bytes().split(b"\n"):
        try:
            out.append(ln.decode("utf-8"))
        except UnicodeDecodeError:
            out.append(ln.decode("cp1252", errors="replace"))
    return list(csv.DictReader(io.StringIO("\n".join(out))))


def lossy(s):   # what a name looks like after the export replaced characters outside Windows-1252 with "?"
    return (s or "").strip().encode("cp1252", errors="replace").decode("cp1252")


def split(v):
    return [x.strip() for x in (v or "").split(";") if x.strip()]


def lang_codes():
    codes = {}
    for r in csv.DictReader(open(ROOT / "config" / "languages.csv", encoding="utf-8")):
        codes[r["name"].split(" (")[0].lower()] = r["code"]
    codes.update(LANG_ALIAS)
    return codes


def person(c):
    name = " ".join(x for x in [c.get("FirstName", ""), c.get("LastName", "")] if x).strip()
    p = {"n": name}
    if c.get("Title"): p["t"] = c["Title"].strip()
    em = (c.get("Email") or "").strip()
    if em and c.get("HasOptedOutOfEmail") != "1":
        p["e"] = em
    if c.get("HasOptedOutOfEmail") == "1": p["oo"] = 1
    if c.get("DoNotCall") != "1":
        ph = (c.get("Phone") or c.get("MobilePhone") or "").strip()
        if ph: p["p"] = ph
    st = c.get("Status__c") or ""
    if st in ("Former", "Inactive"): p["s"] = st
    return p


def load(folder):
    f = Path(folder)
    A, C = read(f / "Account.csv"), read(f / "Contact.csv")
    T, O, L = read(f / "Task.csv"), read(f / "Opportunity.csv"), read(f / "Lead.csv")
    lc = lang_codes()
    contacts, owner_of = defaultdict(list), {}
    for c in C:
        owner_of[c["Id"]] = c["AccountId"]
        if c["LastName"] or c["Email"]:
            contacts[c["AccountId"]].append(person(c))
    acts = defaultdict(list)
    ids = {a["Id"] for a in A}
    for t in T:
        a = t["AccountId"] if t["AccountId"] in ids else (t["WhatId"] if t["WhatId"] in ids else owner_of.get(t["WhoId"]))
        if a:
            acts[a].append((t["ActivityDate"] or t["CreatedDate"][:10], t["Subject"][:60]))
    opps = defaultdict(list)
    for o in O:
        opps[o["AccountId"]].append((o["StageName"], o["CloseDate"], o["IsWon"] == "1"))
    accounts = {}
    for a in A:
        x = {}
        def put(k, v):
            if v: x[k] = v
        put("w", a["Website"].strip()); put("ph", a["Phone"].strip()); put("ci", a["BillingCity"].strip()); put("ge", a["Generic_Email__c"].strip())
        put("ty", split(a["Account_Type__c"])); put("sv", split(a["Service__c"])); put("dm", split(a["Distribution_Method__c"]))
        put("lg", sorted({lc[l.lower()] for l in split(a["language__c"]) if l.lower() in lc}))
        so = {k: a[n].strip() for k, n in (("fb", "Facebook__c"), ("tw", "Twitter__c"), ("ig", "Instagram__c")) if a[n].strip()}
        put("so", so)
        put("au", a["Audience_Size__c"].strip())
        if a["Letter_of_Agreement__c"] == "1": x["loa"] = 1
        put("sg", (a["Signed_On__c"] or "")[:10]); put("ex", (a["Expires_on__c"] or a["Expiration_of_Agreement__c"] or "")[:10])
        if contacts.get(a["Id"]): x["ct"] = contacts[a["Id"]]
        if acts.get(a["Id"]):
            d = sorted(acts[a["Id"]])
            x["act"] = {"n": len(d), "first": d[0][0][:10], "last": d[-1][0][:10], "subj": d[-1][1]}
        if opps.get(a["Id"]):
            lst = opps[a["Id"]]; best = max([o for o in lst if o[2]] or lst, key=lambda o: o[1])
            x["opp"] = [best[0], best[1][:10]]
        accounts[a["Id"]] = {"name": a["Name"].strip(), "type": a["Type"].strip(), "country": a["BillingCountry"].strip(), "status": a["Status__c"].strip(),
                             "industry": a["Industry"].strip(), "x": x}
    leads = []
    for l in L:
        if l["IsConverted"] == "1":
            continue
        p = person({"FirstName": l["FirstName"], "LastName": l["LastName"], "Title": l["Title"], "Email": l["Email"], "Phone": l["Phone"], "MobilePhone": l["MobilePhone"],
                    "HasOptedOutOfEmail": l["HasOptedOutOfEmail"], "DoNotCall": l["DoNotCall"]})
        x = {}
        if l["Website"].strip(): x["w"] = l["Website"].strip()
        if l["City"].strip(): x["ci"] = l["City"].strip()
        if p.get("n") or p.get("e"): x["ct"] = [p]
        leads.append({"name": l["Company"].strip(), "country": l["Country"].strip(), "status": "Lead: " + l["Status"], "industry": l["Industry"].strip(), "x": x, "lead": 1})
    return {"accounts": accounts, "leads": leads}


def attach(sf, X):
    """sf = list of report rows (name, type, country, status ...). Adds s["x"] (details) and s["status"] from the export (Status__c, when set)."""
    pool = defaultdict(list)
    for a in X["accounts"].values():
        pool[(lossy(a["name"]), a["type"], lossy(a["country"]))].append(a)
    hit = 0
    for s in sf:
        k = (lossy(s["name"]), s["type"].strip(), lossy(s["country"]))
        if pool.get(k):
            a = pool[k].pop(0)
            s["x"] = a["x"]; hit += 1
            if a["status"]:
                s["status"] = a["status"]
            if a.get("industry"): s["industry"] = a["industry"]
    return hit
