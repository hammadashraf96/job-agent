<p align="center"><img src="docs/banner.svg" alt="Job Agent: finds, screens and applies to engineering jobs with Claude" width="100%"></p>

**[Run it in your browser →](https://hammadashraf96.github.io/job-agent)** Live openings from company job boards, scored against your resume. No install, no account.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)

There are two ways to use it:

| | In the browser | On your computer |
|---|---|---|
| Finds jobs on | Greenhouse, Lever and Ashby company boards, plus any posting you paste in | LinkedIn |
| Scores with | A built-in matcher, or Claude with your own key | Claude |
| Tailors and writes | Suggests lines and a draft letter; Claude rewrites them if you add a key | Claude |
| Resume | Checks it line by line and builds a one-page Word file | Claude rewrites the bullets of your own file |
| Applies | You do: a bookmark types your details into the company's form | By itself, up to 10 a day |

The browser version keeps your resume, details and list in your browser. If you use Claude, your resume and the posting go to Anthropic. The page never submits anything.

**LinkedIn in the browser version:** LinkedIn has no job search API that outside developers can use, and it bans tools that copy its pages, which is what the LinkedIn MCP servers do. So the page opens LinkedIn's own search with your titles filled in, and scores the postings you paste back.

---

## What the desktop program does

Every day at 9 AM, Job Agent:

1. **Scrapes LinkedIn** across 8 search queries × 5 target locations — only collects jobs with a full external application (no Easy Apply)
2. **Screens each JD with Claude** — scores 1-10 against your resume, auto-skips citizenship/clearance requirements
3. **Tailors your resume** — Claude rewrites bullet points to mirror the JD's language and saves a dated DOCX version
4. **Writes a cover letter** — 3-paragraph, role-specific, never generic
5. **Fills the application form** — supports Workday, Greenhouse, Lever, iCIMS, SmartRecruiters, and a generic fallback
6. **Signs in with Google** — uses "Continue with Google" OAuth wherever available, falls back to email/password
7. **Tracks everything** in a local SQLite database with a live dashboard


### Pipeline

```mermaid
flowchart LR
    A["🔎 Scrape LinkedIn<br/>8 queries × 5 locations"] --> B{"🧠 Claude screens JD<br/>score 1–10"}
    B -- "low score / clearance" --> X["⏭️ Skip"]
    B -- "good match" --> C["📝 Tailor resume<br/>(dated DOCX)"]
    C --> D["✉️ Write cover letter"]
    D --> E["🤖 Fill ATS form<br/>Workday · Greenhouse · Lever · iCIMS"]
    E --> F[("🗄️ SQLite tracker<br/>+ live dashboard")]
```

---

## Supported ATS Platforms

| ATS | Example Companies |
|---|---|
| **Workday** | Intel, AMD, NVIDIA, Marvell, NXP, Renesas, Infineon |
| **Greenhouse** | Many mid-size tech companies |
| **Lever** | Many startups |
| **iCIMS** | Celestica, Jabil, Sanmina, Delta Electronics |
| **SmartRecruiters** | Various |
| **Generic** | Any company career page |

---

## Quick Start

### 1. Clone and setup
```bash
git clone https://github.com/hammadashraf96/job-agent.git
cd job-agent
python setup.py
```

### 2. Add your details
Put your resume at `data/resume.pdf` and `data/resume.docx`, fill in `data/profile.json`, and edit `data/credentials.csv`:
```csv
service,email,password
linkedin,you@gmail.com,your_password
google,you@gmail.com,your_google_password
```

### 3. Connect Claude
Sign in with [Anthropic's command-line tool](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart), or set an API key:
```powershell
ant auth login

# or, in Windows PowerShell
$env:ANTHROPIC_API_KEY = "sk-ant-..."

# or, on macOS and Linux
export ANTHROPIC_API_KEY="sk-ant-..."

# Or add it permanently in run_agent.bat (line 8)
```

### 4. Run
```bash
python main.py          # GUI dashboard (recommended)
python main.py --once   # single run, then exit
python main.py --cli    # headless daemon (runs at 9 AM daily)
```

**Good to know:** LinkedIn doesn't allow automated browsing and may restrict an account that does it. The program submits applications in your name, with the tailored resume attached, so watch its first runs. An application counts as sent only when the site confirms it; the rest are marked `FAILED` to check by hand.

**Windows users:** just double-click `run_setup.bat` then `run_agent.bat`.

---

## Configuration

Everything lives in `config.py`:

```python
SEARCH_QUERIES = [
    "Test Engineer semiconductor",
    "ATE Engineer",
    "Hardware Test Engineer",
    # ... add or remove queries
]

SEARCH_LOCATIONS = [
    "Austin, Texas",
    "San Jose, California",
    # ... your target cities
]

DAILY_APPLICATION_LIMIT = 10    # max applications per day
MIN_RELEVANCE_SCORE = 6         # Claude score threshold (1-10)
SCHEDULE_HOUR = 9               # run at 9 AM daily
SKIP_EASY_APPLY = True          # always skip Easy Apply
```

Your personal info (name, phone, salary, EEO, resume paths) goes in `data/profile.json`, which git ignores. `python setup.py` creates it from `data/profile.json.example`.

---

## Project Structure

```
job_agent/
├── main.py                  # Entry point (GUI / CLI / --once)
├── agent.py                 # Main orchestrator
├── config.py                # Search settings, schedule, paths
├── profile.py               # Loads data/profile.json for form-filling
├── scheduler.py             # Built-in daily scheduler
│
├── core/
│   ├── claude.py            # The one place that calls Claude
│   ├── job_tracker.py       # SQLite DB (status state machine)
│   ├── screener.py          # Claude-powered JD scorer
│   ├── resume_parser.py     # PDF/DOCX text extractor
│   └── google_auth.py       # Google OAuth handler
│
├── scrapers/
│   └── linkedin.py          # LinkedIn search + job card scraper
│
├── ats_handlers/
│   ├── workday.py           # Workday multi-step form filler
│   ├── greenhouse.py        # Greenhouse handler
│   ├── lever.py             # Lever handler
│   ├── icims.py             # iCIMS handler
│   ├── smartrecruiters.py   # SmartRecruiters handler
│   ├── generic.py           # Fallback for unknown ATS
│   └── router.py            # ATS auto-detection
│
├── cv_optimizer/
│   └── optimizer.py         # Claude resume rewriter + cover letter
│
├── ui/
│   └── app.py               # Tkinter dashboard
│
├── data/
│   ├── credentials.csv      # Your logins (gitignored)
│   ├── jobs.db              # SQLite tracker (gitignored)
│   └── cv_versions/         # Tailored resume DOCXs (gitignored)
│
├── *.html, app.js, lib/     # The browser version (GitHub Pages)
├── test/                    # Tests for both
│
└── logs/
    └── agent.log            # Full run log (gitignored)
```

---

## Application Status Flow

```
NEW → SCREENED → APPROVED → CV_OPTIMIZED → APPLYING → APPLIED ✓
                                                     ↘ FAILED ✗
                                                     ↘ SKIPPED
                                                     ↘ CAPTCHA_BLOCKED ⚠
```

---

## CAPTCHA Handling

When a CAPTCHA is detected, the agent:
1. Pauses and leaves the browser window open
2. Waits 90 seconds for you to solve it manually
3. Retries the application once after you solve it
4. Marks as `CAPTCHA_BLOCKED` and moves on if not resolved

---

## Requirements

- Python 3.10+
- A Claude Console account (the sign-in above, or an [API key](https://platform.claude.com/settings/keys))
- LinkedIn account
- Google account (optional, for OAuth sign-in)
- Your resume as PDF and DOCX

---

## Tests

```bash
node --test test/*.mjs      # the browser version's scoring, links, resume builder and files
python test/test_agent.py   # form answers, confirmations and Claude's replies; applies nowhere
```

---

## License

[MIT](LICENSE) — free to use, modify, and distribute.

## Site design

The page in `index.html` and `style.css` uses a theme adapted from Wayfind in [Hallmark](https://github.com/Nutlope/hallmark) (MIT) and a token scale after [Astryx](https://github.com/meta/astryx) (MIT). The line drawings on the route, Rules and Platforms are this site's own (see Drawings below). Fonts are self-hosted (SIL Open Font License). The route takes its structure from [Process Stepper](https://21st.dev/@floodesign/components/process-stepper-line-art) on 21st.dev.

## Drawings

The line drawings in `vendor/drawings-route.js`, `vendor/drawings-rules.js` and `vendor/drawings-platforms.js` were made for this site. They are not covered by this repository's license: (c) 2026 Hammad Ashraf, all rights reserved. They are drawn on the core of [Hairline](https://github.com/lucasmarkes/hairline) by Lucas Marques, which is MIT licensed (see `vendor/hairline.LICENSE`).
