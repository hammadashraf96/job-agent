"""
Central configuration for the Job Agent.
Edit this file to change search targets, daily limits, scheduling, etc.
"""

import os

# ── Search Settings ──────────────────────────────────────────────────────────
SEARCH_QUERIES = [
    "Test Engineer semiconductor",
    "ATE Engineer",
    "Hardware Test Engineer",
    "Validation Engineer semiconductor",
    "Test Development Engineer",
    "RF Test Engineer",
    "Mixed Signal Test Engineer",
    "SoC Test Engineer",
]

SEARCH_LOCATIONS = [
    "Austin, Texas",
    "Dallas, Texas",
    "San Jose, California",
    "Santa Clara, California",
    "San Francisco Bay Area",
]

# ── Daily Limits ─────────────────────────────────────────────────────────────
DAILY_APPLICATION_LIMIT = 10        # Max applications per day
DAILY_SCRAPE_LIMIT = 100            # Max jobs to scrape per run
MIN_RELEVANCE_SCORE = 6             # Claude score 1-10; skip below this
SKIP_EASY_APPLY = True              # Always True per user request

# ── Scheduling ───────────────────────────────────────────────────────────────
SCHEDULE_ENABLED = True
SCHEDULE_HOUR = 9                   # 9 AM local time
SCHEDULE_MINUTE = 0

# ── Browser ──────────────────────────────────────────────────────────────────
HEADLESS = False                    # False = visible browser (recommended)
SLOW_MO = 50                        # ms between Playwright actions
BROWSER_STATE_FILE = "data/browser_state.json"   # Saved login session
PAGE_TIMEOUT = 30_000               # ms

# ── Paths ────────────────────────────────────────────────────────────────────
RESUME_PDF  = r"C:\Personal\Snap Inc\Hammad Ashraf - Resume.pdf"
RESUME_DOCX = r"C:\Personal\Snap Inc\HAMMAD_ASHRAF_Resume.docx"
CREDENTIALS_FILE = "data/credentials.csv"
DB_FILE = "data/jobs.db"
LOG_FILE = "logs/agent.log"
CV_VERSIONS_DIR = "data/cv_versions"

# ── Claude API ───────────────────────────────────────────────────────────────
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
CLAUDE_MODEL = "claude-opus-4-6"
CV_OPTIMIZE = True                  # Rewrite resume bullets per JD
GENERATE_COVER_LETTER = True        # Generate custom cover letter per job

# ── Sponsorship ───────────────────────────────────────────────────────────────
VISA_STATUS = "H1B"                 # Used in sponsorship questions
REQUIRES_SPONSORSHIP = True

# ── Target Companies (skip if already applied or blacklisted) ─────────────────
BLACKLISTED_COMPANIES: list[str] = []   # e.g. ["Qualcomm"] to never apply
PREFERRED_COMPANIES: list[str] = [
    "Infineon", "Cirrus Logic", "Texas Instruments", "NXP", "Renesas",
    "Microchip", "Marvell", "Broadcom", "Intel", "AMD", "NVIDIA",
    "Celestica", "Jabil", "Sanmina", "Delta Electronics",
    "Advantest", "Teradyne", "National Instruments", "Keysight",
]
