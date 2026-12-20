"""
Loads your applicant profile from data/profile.json.
Used by ATS form-fillers to auto-populate fields.

data/profile.json holds personal details, so git ignores it.
Copy data/profile.json.example to data/profile.json and fill it in.
"""

import json
from pathlib import Path

PROFILE_FILE = Path(__file__).parent / "data" / "profile.json"

if not PROFILE_FILE.exists():
    raise SystemExit(
        "No applicant profile found. Copy data/profile.json.example to "
        "data/profile.json and fill in your details."
    )

PROFILE = json.loads(PROFILE_FILE.read_text(encoding="utf-8"))
