# Job Agent v2 — Hammad Ashraf

Automated LinkedIn job application agent. Runs daily, finds non-Easy-Apply jobs in
semiconductor/ATE engineering roles, screens them with Claude, optimizes your resume
per-JD, generates a cover letter, and submits the full application form.

---

## Quick Start

```bash
# 1. Install dependencies
python setup.py

# 2. Edit your LinkedIn credentials
#    Open: data/credentials.csv
#    Fill in: linkedin,your_email,your_password

# 3. Set your Anthropic API key (PowerShell)
$env:ANTHROPIC_API_KEY = "sk-ant-..."

# 4. Run
python main.py              # GUI mode (recommended)
python main.py --once       # Run once immediately, then exit
python main.py --cli        # Daemon mode (runs at 9 AM daily)
```

---

## What it does each day

1. **Scrape** — Searches LinkedIn for 8 query × 5 location combinations.
   Only collects jobs with an external "Apply" button (skips Easy Apply).
2. **Screen** — Claude scores each JD 1–10 against your resume. Jobs below 6
   are skipped. Jobs requiring citizenship/clearance are auto-skipped.
3. **Optimize** — For approved jobs, Claude rewrites your bullet points to mirror
   JD language (saved as a dated DOCX in `data/cv_versions/`).
4. **Cover Letter** — Claude generates a tailored 3-paragraph cover letter.
5. **Apply** — Opens the company career page, detects the ATS, and fills the form.
   Supports: **Workday**, **Greenhouse**, **Lever**, **iCIMS**, **SmartRecruiters**,
   and a generic fallback.
6. **Track** — All results saved to `data/jobs.db` (SQLite).

---

## Files to edit

| File | What to change |
|---|---|
| `data/credentials.csv` | Your LinkedIn email/password |
| `config.py` | Search queries, locations, daily limit, schedule time |
| `profile.py` | Phone number, salary target, school, EEO |
| `config.py` → `RESUME_PDF` | Path to your resume PDF |
| `config.py` → `RESUME_DOCX` | Path to your resume DOCX (for CV optimizer) |

---

## ATS Support

| ATS | Companies that use it |
|---|---|
| Workday | Intel, AMD, NVIDIA, Marvell, Broadcom, Renesas, NXP |
| Greenhouse | Many startups and mid-size tech companies |
| Lever | Many startups and mid-size tech companies |
| iCIMS | Celestica, Jabil, Sanmina, Delta Electronics |
| SmartRecruiters | Various |
| Generic | Any other company career page |

---

## Troubleshooting

**LinkedIn asks for CAPTCHA / 2FA:** The browser window will stay open —
solve it manually and the agent resumes automatically.

**"ANTHROPIC_API_KEY not set":** Set the environment variable before running.
Without it, screening and CV-optimization are disabled (applications still go out
with your original resume and no cover letter).

**Application fails on a specific site:** Check `logs/agent.log` for details.
The ATS handler may need selector updates — LinkedIn and ATS vendors change their DOM.

**"Daily limit reached":** Normal — the agent stops after 10 applications per day.

---

## Database

The SQLite database at `data/jobs.db` has a `jobs` table.
You can open it with any SQLite viewer (e.g., DB Browser for SQLite).

Status flow:
```
NEW → SCREENED → APPROVED → CV_OPTIMIZED → APPLYING → APPLIED
                                                    ↘ FAILED
                                                    ↘ SKIPPED
                                                    ↘ CAPTCHA_BLOCKED
```
