"""Settings for the page "UN Video releases".

    python pipeline/build/releases.py

Reads  config/releases.yaml, config/releases_mail.yaml (mail template; goes into the key "mail")
Writes site/data/releases.json  (loaded by site/assets/releases.js)

Also called by pipeline/build/site_data.py, so the automatic update keeps it in step. Stops with a clear
message when a pattern in the config is not a valid regular expression.
"""
import json
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
CFG = ROOT / "config"


def build():
    rules = yaml.safe_load(open(CFG / "releases.yaml", encoding="utf-8"))
    errors = []
    patterns = list(rules.get("noise_lines") or []) + [g.get("pattern", "") for g in rules.get("type_guess") or []]
    for p in patterns:
        # the page uses JavaScript: the inline flag (?i) is the only Python-only part, the page removes it
        try:
            re.compile(p)
        except re.error as e:
            errors.append(f"releases.yaml: pattern {p!r} is not valid: {e}")
    for key in ("daily_heading", "list_heading", "looking_ahead_heading", "default_days", "merge"):
        if key not in rules:
            errors.append(f"releases.yaml: '{key}' is missing")
    if errors:
        sys.exit("\n".join(errors))
    mail = yaml.safe_load(open(CFG / "releases_mail.yaml", encoding="utf-8"))
    for key in ("subject", "body", "terms_url", "kinds", "type_words", "angle_templates"):
        if key not in mail:
            errors.append(f"releases_mail.yaml: '{key}' is missing")
    for name in ("media", "ngo"):
        if name not in (mail.get("kinds") or {}):
            errors.append(f"releases_mail.yaml: kinds.{name} is missing")
    if errors:
        sys.exit("\n".join(errors))
    rules["mail"] = mail
    out = ROOT / "site" / "data" / "releases.json"
    json.dump(rules, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return out


if __name__ == "__main__":
    print("wrote", build())
