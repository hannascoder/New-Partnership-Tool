"""Why a website check failed: "dead", "blocked" or "unclear" (owner, 01.12.2026).

    dead     the address no longer exists / refuses connections -> the website is probably closed
    blocked  the site answered, but refused our automatic visit (HTTP 403 / 429, certificate or
             server error): it EXISTS, we only could not read it
    unclear  time-out, "404", anything else

The word lists are in config/rules.yaml, section automation (dead_errors, blocked_errors).
Used by classify.py (card text, filter) and in line with pipeline/automation/website_state.py.
"""
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
_rules = None


def website_problem(error):
    global _rules
    if _rules is None:
        auto = yaml.safe_load(open(ROOT / "config" / "rules.yaml", encoding="utf-8")).get("automation") or {}
        _rules = ([x.lower() for x in auto.get("dead_errors") or []], [x.lower() for x in auto.get("blocked_errors") or []])
    e = str(error or "").lower()
    if any(d in e for d in _rules[0]):
        return "dead"
    if any(b in e for b in _rules[1]):
        return "blocked"
    return "unclear"
