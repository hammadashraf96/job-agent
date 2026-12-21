<p align="center"><img src="docs/banner.svg" alt="Job Agent: finds, screens and applies to engineering jobs with Claude" width="100%"></p>

> **Applies to 10 engineering jobs per day — automatically.**
> Scrapes LinkedIn, skips Easy Apply, fills full ATS forms, tailors your resume with Claude AI, and generates a custom cover letter for every application.

[![Live Demo](https://img.shields.io/badge/Live-Demo-6c63ff?style=for-the-badge&logo=github)](https://hammadashraf96.github.io/job-agent)
&nbsp;
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![Playwright](https://img.shields.io/badge/Browser-Playwright-green.svg)](https://playwright.dev/)
[![Claude AI](https://img.shields.io/badge/AI-Claude%20API-orange.svg)](https://anthropic.com)

🌐 **[View landing page →](https://hammadashraf96.github.io/job-agent)**

---

## What it does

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

### 2. Add your credentials
Edit `data/credentials.csv`:
```csv
service,email,password
linkedin,you@gmail.com,your_password
google,you@gmail.com,your_google_password
```

### 3. Set your API key
```powershell
# Windows PowerShell
$env:ANTHROPIC_API_KEY = "sk-ant-..."

# Or add it permanently in run_agent.bat (line 8)
```

### 4. Run
```bash
python main.py          # GUI dashboard (recommended)
python main.py --once   # single run, then exit
python main.py --cli    # headless daemon (runs at 9 AM daily)
```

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
- Anthropic API key ([get one here](https://console.anthropic.com/))
- LinkedIn account
- Google account (optional, for OAuth sign-in)
- Your resume as PDF and DOCX

---

## License

[MIT](LICENSE) — free to use, modify, and distribute.

## Site design

The page in `index.html` and `style.css` uses a theme adapted from Wayfind in [Hallmark](https://github.com/Nutlope/hallmark) (MIT) and a token scale after [Astryx](https://github.com/meta/astryx) (MIT). The route's seven line drawings are original to this site and are now published as [Linework](https://hammadashraf96.github.io/linework/) (source here in `drawings-src/`), built on the engine of [Hairline](https://github.com/lucasmarkes/hairline) (MIT, license in `vendor/`); the drawings on Rules and Platforms are this site's own (see Drawings below). Fonts are self-hosted (SIL Open Font License). The route takes its structure from [Process Stepper](https://21st.dev/@floodesign/components/process-stepper-line-art) on 21st.dev.

## Drawings

The line drawings in `vendor/drawings-rules.js` and `vendor/drawings-platforms.js` were made for this site. They are not covered by this repository's license: (c) 2026 Hammad Ashraf, all rights reserved. They are drawn on the core of [Hairline](https://github.com/lucasmarkes/hairline) by Lucas Marques, which is MIT licensed (see `vendor/hairline.LICENSE`).
