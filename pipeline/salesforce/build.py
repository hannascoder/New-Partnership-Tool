"""Salesforce partner list -> encrypted file for the website (owner 07.12.2026).

The Salesforce report is CONFIDENTIAL and the repository is public. So the matching result
(outlet id -> Salesforce status) is encrypted (AES-256-GCM, key from a passphrase with PBKDF2)
and only the ciphertext is committed: site/data/partners.enc.json. The website asks for the
passphrase once (assets/partners.js) and decrypts in the browser.

  SF_PASSPHRASE=... python pipeline/salesforce/build.py <report.xlsx> [out_dir]

- <report.xlsx>: Salesforce report "Accounts Report for Database" (columns Account Name, Type,
  Region, Billing Country, Last Activity; the status is the group heading above each block).
- out_dir (default ./private, git-ignored): readable Excel files for the owner (never commit them).
Matching = name + country only (the report has no website). Tiers: "yes" (same name),
"probable" (same name apart from words like Radio/TV/FM, or part of a longer name) -> flagged on the site;
"check" (similar) -> only in the Excel for a manual decision (decisions can go into
config/salesforce_decisions.csv, which is NOT private: ids only, no names).
"""
import base64, collections, csv, difflib, json, os, re, secrets, sys, unicodedata
from pathlib import Path

import openpyxl
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ROOT = Path(__file__).resolve().parents[2]
ITER = 250_000


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower().replace("&", " and ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", s)).strip()


GEN = set("the a an of de la le el los las do da du das dos and y e et radio radios tv television televisao tele canal emisora emisoras stereo estereo hd digital sa ltd llc inc corp fm am".split())
MEDIUM = {"radio": "radio", "radios": "radio", "tv": "tv", "television": "tv", "televisao": "tv", "tele": "tv", "canal": "tv"}
toks = lambda s: norm(s).split()
core_t = lambda s: [w for w in toks(s) if w not in GEN and not re.fullmatch(r"[\d.]+", w)]
medium = lambda s: {MEDIUM[w] for w in toks(s) if w in MEDIUM}

COUNTRY_EXTRA = {"usa": "USA", "the us": "USA", "us": "USA", "united states": "USA", "drc": "COD", "democratic republic of the congo drc": "COD", "uk": "GBR",
                 "russia": "RUS", "south korea": "KOR", "korea": "KOR", "iran": "IRN", "syria": "SYR", "venezuela": "VEN", "bolivia": "BOL", "tanzania": "TZA",
                 "vietnam": "VNM", "laos": "LAO", "moldova": "MDA", "ivory coast": "CIV", "cote d ivoire": "CIV", "taiwan": "TWN", "palestine": "PSE",
                 "palestine territory known as": "PSE", "czech republic": "CZE", "congo": "COG", "republic of the congo": "COG", "brunei": "BRN",
                 "netherlands": "NLD", "puerto rico": "PRI", "hong kong": "HKG", "china hong kong": "HKG", "kosovo": "XKX", "guadeloupe": "GLP", "aruba": "ABW"}


def load_countries():
    cn, names = dict(COUNTRY_EXTRA), {}
    for r in csv.DictReader(open(ROOT / "config" / "countries.csv", encoding="utf-8")):
        names[r["iso3"]] = r["name"]
        for nm in [r["name"]] + [a for a in r["aliases"].split(";") if a]:
            cn[norm(nm)] = r["iso3"]
    return cn, names


def read_report(path):
    rows = list(openpyxl.load_workbook(path, read_only=True).worksheets[0].iter_rows(values_only=True))
    out, status = [], None
    for i, r in enumerate(rows[9:], 9):
        if r[1] == "Subtotal":
            continue
        if r[1] == "Total" or (r[1] or "").startswith("Confidential"):
            break
        if i == 9:
            status = "(no status)"
        elif r[1] not in (None, ""):
            status = r[1]
        if r[3] is None:
            continue
        out.append(dict(row=i + 1, status=status, name=str(r[3]).strip(), type=r[4] or "", region=r[5] or "", country=r[6] or "", last=str(r[7] or "")))
    return out


def load_tool():
    tool = []
    for f in sorted((ROOT / "site" / "data").glob("outlets-*.json")) + sorted((ROOT / "site" / "data").glob("ngos-*.json")):
        for o in json.load(open(f, encoding="utf-8")):
            tool.append(dict(id=o["i"], name=o["n"], iso=o.get("c"), web=o.get("w") or "", kind="NGO" if o.get("ng") else "Media"))
    return tool


def match(sf, tool, cn, names):
    full, bytok = collections.defaultdict(list), collections.defaultdict(list)
    for t in tool:
        for p in {t["name"]} | set(re.split(r"\s+[-–/|]\s+", t["name"])):
            full[norm(p)].append(t)
            ct = core_t(p)
            for w in set(ct):
                if len(w) >= 4:
                    bytok[w].append((t, " ".join(ct), p))
    compat = lambda iso, t: (not iso) or (not t["iso"]) or iso == t["iso"]
    for s in sf:
        c = s["country"]
        iso = cn.get(norm(c)) or cn.get(norm(re.sub(r"\(.*?\)", "", c)))
        s["iso"], s["tier"], s["m"] = iso, "no", None
        n, ct = norm(s["name"]), core_t(s["name"])
        L = [t for t in full.get(n, []) if compat(iso, t)]
        if L and len(n) > 2:
            L.sort(key=lambda t: (t["iso"] != iso, norm(t["name"]) != n))
            s["tier"], s["m"] = ("yes" if norm(L[0]["name"]) == n else "probable"), L[0]
            continue
        cname = set(norm(names.get(iso, "")).split()) if iso else set()
        distinct = [w for w in ct if w not in cname and len(w) >= 3]
        if not distinct or not iso:
            continue
        cands, seen = [], set()
        for w in set(distinct):
            for t, tc, p in bytok.get(w, []):
                if (t["id"], p) in seen or t["iso"] != iso:
                    continue
                seen.add((t["id"], p))
                ds = {x for x in toks(s["name"]) if x.isdigit() and len(x) <= 2}
                dt = {x for x in toks(p) if x.isdigit() and len(x) <= 2}
                if ds and dt and ds != dt:
                    continue
                ms, mt = medium(s["name"]), medium(p)
                if ms and mt and not (ms & mt):
                    continue
                cands.append((difflib.SequenceMatcher(None, " ".join(ct), tc).ratio(), t))
        if cands:
            r, t = max(cands, key=lambda x: x[0])
            if r >= 0.999:
                s["tier"], s["m"] = "probable", t
            elif r >= 0.85:
                s["tier"], s["m"] = "check", t
    return sf


def apply_decisions(sf):
    """config/salesforce_decisions.csv: tool_id,salesforce_row,decision (yes/no) for the 'check' tier. Ids and row numbers only."""
    p = ROOT / "config" / "salesforce_decisions.csv"
    if not p.exists():
        return
    d = {(r["salesforce_row"], r["tool_id"]): r["decision"] for r in csv.DictReader(open(p, encoding="utf-8"))}
    for s in sf:
        if s["tier"] == "check" and (str(s["row"]), s["m"]["id"]) in d:
            s["tier"] = "yes" if d[(str(s["row"]), s["m"]["id"])] == "yes" else "no"
            if s["tier"] == "no":
                s["m"] = None


def encrypt(obj, passphrase):
    salt, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    key = PBKDF2HMAC(hashes.SHA256(), 32, salt, ITER).derive(passphrase.encode())
    ct = AESGCM(key).encrypt(iv, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), None)
    b = lambda x: base64.b64encode(x).decode()
    return {"v": 1, "kdf": "PBKDF2-SHA256", "iter": ITER, "salt": b(salt), "iv": b(iv), "ct": b(ct)}


def main():
    report, out = Path(sys.argv[1]), Path(sys.argv[2] if len(sys.argv) > 2 else ROOT / "private")
    pw = os.environ.get("SF_PASSPHRASE")
    if not pw or len(pw) < 12:
        sys.exit("Set SF_PASSPHRASE (at least 12 characters).")
    cn, names = load_countries()
    sf = read_report(report)
    match(sf, load_tool(), cn, names)
    apply_decisions(sf)
    flags = {}
    for s in sf:
        if s["tier"] in ("yes", "probable") and s["m"]["id"] not in flags:
            flags[s["m"]["id"]] = [s["status"], s["name"]]
        elif s["tier"] in ("yes", "probable") and s["status"] == "Current":
            flags[s["m"]["id"]][0] = "Current"  # several accounts for one outlet: Current wins
    enc = encrypt({"built": "2026-12-07", "p": flags}, pw)
    (ROOT / "site" / "data" / "partners.enc.json").write_text(json.dumps(enc), encoding="utf-8")
    out.mkdir(parents=True, exist_ok=True)
    json.dump(sf, open(out / "salesforce_match.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(len(sf), "accounts;", collections.Counter(s["tier"] for s in sf), "->", len(flags), "tool entries flagged")


if __name__ == "__main__":
    main()
