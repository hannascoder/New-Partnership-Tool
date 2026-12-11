#!/usr/bin/env python3
"""Reads the PRIVATE outreach state (Yes / No / Contacted of the colleagues) from Cloudflare KV, so that the monthly list never proposes a
partner again that somebody removed with "No" (owner, 11.12.2026; plan: docs/OUTREACH_PLAN.md).

  python3 pipeline/outreach/pull_decisions.py      # run by .github/workflows/outreach.yml before build.py

Needs three GitHub secrets (set once, see docs/OUTREACH_PLAN.md):
  CLOUDFLARE_API_TOKEN          token with the permission "Workers KV Storage: Read" (account level)
  CLOUDFLARE_ACCOUNT_ID         the account id (Cloudflare dashboard, right column of "Workers & Pages")
  CLOUDFLARE_KV_NAMESPACE_ID    the id of the KV namespace that the Worker uses (binding OUTREACH / RELEASES in wrangler.jsonc)
Writes work/outreach_state.json (git-ignored, never committed: the repository is public). The log shows COUNTS ONLY, never ids.
Without the secrets nothing is read (only config/outreach_decisions.csv counts). A wrong token or an answer that cannot be read stops the
run with an error: better no list than a list with partners that were removed.
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "work" / "outreach_state.json"


def main():
    acc, tok, ns = (os.environ.get(k, "").strip() for k in ("CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_KV_NAMESPACE_ID"))
    if not (acc and tok and ns):
        print("Cloudflare secrets are not set: the shared Yes / No list is not read (only config/outreach_decisions.csv counts).")
        return
    url = f"https://api.cloudflare.com/client/v4/accounts/{acc}/storage/kv/namespaces/{ns}/values/outreach%3Astate"
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + tok})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            state = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            state = {"dec": {}, "con": {}}   # nobody has decided anything yet
        else:
            sys.exit(f"Cloudflare KV answered {e.code}: check the three secrets and the token permission (Workers KV Storage: Read)")
    except Exception as e:  # network, bad json
        sys.exit("Could not read the outreach state from Cloudflare: " + type(e).__name__)
    dec = state.get("dec") or {}
    if not isinstance(dec, dict):
        sys.exit("The outreach state in Cloudflare has an unexpected shape")
    OUT.parent.mkdir(exist_ok=True)
    json.dump({"dec": dec, "con": state.get("con") or {}}, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    no = sum(1 for v in dec.values() if v and v[0] == "no" and not str(v[1]).endswith("s"))
    print(f"Outreach state read: {len(dec)} decisions ({no} binding 'No'), {len(state.get('con') or {})} contacted.")


if __name__ == "__main__":
    main()
