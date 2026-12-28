"""
Main agent orchestrator.
Coordinates: LinkedIn scrape → Claude screen → CV optimize → apply → track.
"""

import asyncio
import logging
import csv
from pathlib import Path

from playwright.async_api import async_playwright, TimeoutError as PWTimeout

import config
from profile import PROFILE
from core.job_tracker import JobTracker
from core.claude import problem
from core.screener import Screener
from core.resume_parser import get_resume_text
from core.google_auth import try_google_signin_on_page, click_google_signin
from cv_optimizer.optimizer import CVOptimizer
from scrapers.linkedin import LinkedInScraper
from ats_handlers import detect_ats, get_handler

logger = logging.getLogger(__name__)


def load_credentials() -> dict:
    creds = {
        "linkedin_email": "",
        "linkedin_password": "",
        "google_email": "",
        "google_password": "",
    }
    path = Path(config.CREDENTIALS_FILE)
    if not path.exists():
        raise FileNotFoundError(
            f"Credentials file not found: {path}\n"
            "Copy data/credentials.csv.example to data/credentials.csv and fill it in."
        )
    with open(path, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            svc = row.get("service", "").lower().strip()
            if svc == "linkedin":
                creds["linkedin_email"] = row["email"].strip()
                creds["linkedin_password"] = row["password"].strip()
            elif svc == "google":
                creds["google_email"] = row["email"].strip()
                creds["google_password"] = row["password"].strip()

    # If no google row, fall back to LinkedIn email for Google login
    if not creds["google_email"]:
        creds["google_email"] = creds["linkedin_email"]
        creds["google_password"] = creds["linkedin_password"]

    return creds


class JobAgent:
    def __init__(self, log_callback=None):
        self.tracker = JobTracker(config.DB_FILE)
        self.optimizer = CVOptimizer(config.ANTHROPIC_API_KEY, config.CLAUDE_MODEL)
        self.resume_text = get_resume_text(config.RESUME_PDF, config.RESUME_DOCX)
        self.screener = Screener(config.ANTHROPIC_API_KEY, config.CLAUDE_MODEL, self.resume_text, PROFILE)
        self.log_cb = log_callback
        self.config = config

    def _log(self, msg: str, level: str = "info"):
        getattr(logger, level)(msg)
        if self.log_cb:
            self.log_cb(msg)

    # ── Main Entry ─────────────────────────────────────────────────────────

    async def run_daily(self):
        """Full pipeline: scrape → screen → apply (up to DAILY_APPLICATION_LIMIT)."""
        applied_today = self.tracker.applied_today()
        remaining = config.DAILY_APPLICATION_LIMIT - applied_today
        if remaining <= 0:
            self._log(f"Daily limit of {config.DAILY_APPLICATION_LIMIT} already reached.")
            return

        self._log(f"Starting daily run. Applied today: {applied_today}. Targeting {remaining} more.")

        # Stop here, with a plain reason, rather than partway through with a browser open
        why = "" if self.resume_text else f"No resume text found. Put your resume at {config.RESUME_PDF} or {config.RESUME_DOCX}."
        try:
            creds = load_credentials()
        except FileNotFoundError as e:
            why = why or str(e)
        why = why or problem(self.screener.client)
        if why:
            self._log(why, "error")
            return

        async with async_playwright() as pw:
            browser = await pw.chromium.launch(
                headless=config.HEADLESS,
                slow_mo=config.SLOW_MO,
            )
            state_path = Path(config.BROWSER_STATE_FILE)
            ctx_kwargs = {
                "viewport": {"width": 1280, "height": 900},
                "user_agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
            }
            if state_path.exists():
                ctx_kwargs["storage_state"] = str(state_path)

            context = await browser.new_context(**ctx_kwargs)
            page = await context.new_page()

            try:
                # ── Login to LinkedIn ──────────────────────────────────────
                logged_in = await self._linkedin_login(page, context, creds)
                if not logged_in:
                    self._log("LinkedIn login failed. Aborting.", "error")
                    return

                # ── Scrape ─────────────────────────────────────────────────
                scraper = LinkedInScraper(config)
                scraper.context = context
                scraper.page = page

                new_jobs = []
                async for job in scraper.scrape_jobs(self.tracker, max_jobs=config.DAILY_SCRAPE_LIMIT):
                    self.tracker.upsert_job(job)
                    new_jobs.append(job)
                    self._log(f"Found: {job['title']} @ {job['company']} ({job['location']})")

                self._log(f"Scraped {len(new_jobs)} new jobs.")

                # ── Screen ─────────────────────────────────────────────────
                approved_jobs = []
                for job in new_jobs:
                    score, reason, skip = self.screener.screen(
                        job.get("description", ""),
                        job.get("title", ""),
                        job.get("company", ""),
                    )
                    self.tracker.set_score(job["job_id"], score, reason)

                    if skip or score < config.MIN_RELEVANCE_SCORE:
                        self._log(f"SKIP [{score:.0f}/10] {job['title']} @ {job['company']}: {reason}")
                        self.tracker.mark_skipped(job["job_id"], reason)
                    else:
                        self._log(f"APPROVED [{score:.0f}/10] {job['title']} @ {job['company']}")
                        self.tracker.update_status(job["job_id"], "APPROVED")
                        approved_jobs.append(job)

                self._log(f"{len(approved_jobs)} jobs approved for application.")

                # ── Apply ──────────────────────────────────────────────────
                applied = 0
                for job in approved_jobs:
                    if applied >= remaining:
                        self._log("Daily limit reached. Stopping.")
                        break

                    success = await self._apply_to_job(job, context, creds)
                    if success:
                        applied += 1
                        self._log(f"✓ Applied [{applied}/{remaining}]: {job['title']} @ {job['company']}")
                    else:
                        self._log(f"✗ Failed: {job['title']} @ {job['company']}")

                self._log(f"Daily run complete. Applied to {applied} jobs today.")

            finally:
                await context.storage_state(path=str(state_path))
                self._log("Session saved.")
                await browser.close()

    # ── Apply to a single job ──────────────────────────────────────────────

    async def _apply_to_job(self, job: dict, context, creds: dict) -> bool:
        apply_url = job.get("apply_url", "")
        if not apply_url:
            self.tracker.mark_skipped(job["job_id"], "No apply URL")
            return False

        ats_type = detect_ats(apply_url)
        self._log(f"Applying via {ats_type.upper()}: {job['title']} @ {job['company']}")
        self.tracker.update_status(job["job_id"], "APPLYING", ats_type=ats_type)

        # Generate cover letter
        cover_letter = ""
        if config.GENERATE_COVER_LETTER:
            cover_letter = self.optimizer.generate_cover_letter(
                PROFILE, job["title"], job["company"], job.get("description", "")
            )

        # Optimize CV
        cv_path = config.RESUME_PDF
        if config.CV_OPTIMIZE:
            result = self.optimizer.optimize_resume(
                self.resume_text, job.get("description", "")
            )
            if result.get("bullets"):
                saved = self.optimizer.save_cv_version(
                    config.RESUME_DOCX,
                    result["bullets"],
                    job["company"],
                    job["title"],
                    config.CV_VERSIONS_DIR,
                )
                if saved:
                    cv_path = saved  # send the tailored version
                    self.tracker.update_status(job["job_id"], "CV_OPTIMIZED", cv_version_path=saved)

        # Open new tab for application
        app_page = await context.new_page()
        try:
            await app_page.goto(apply_url, wait_until="domcontentloaded",
                                timeout=config.PAGE_TIMEOUT)
            await asyncio.sleep(2)

            # ── Try Google Sign-In first ───────────────────────────────────
            google_used = await try_google_signin_on_page(
                app_page, context,
                creds["google_email"],
                creds["google_password"],
            )
            if google_used:
                self._log(f"  → Signed in with Google on {ats_type.upper()}")
                await asyncio.sleep(2)
                # Re-navigate to apply URL in case Google redirected away
                await app_page.goto(apply_url, wait_until="domcontentloaded",
                                    timeout=config.PAGE_TIMEOUT)
                await asyncio.sleep(2)

            handler = get_handler(ats_type, app_page, PROFILE,
                                  cv_path, config.RESUME_DOCX, cover_letter,
                                  creds.get("google_email", ""),
                                  creds.get("google_password", ""))
            success = await handler.fill_and_submit()

            if success:
                self.tracker.mark_applied(job["job_id"])
                return True
            else:
                self.tracker.mark_failed(job["job_id"], "No confirmation from the site; check it by hand")
                return False

        except RuntimeError as e:
            if "CAPTCHA_DETECTED" in str(e):
                self._log(f"⚠ CAPTCHA on {job['title']} @ {job['company']}. Waiting 90s…", "warning")
                self.tracker.update_status(job["job_id"], "CAPTCHA_BLOCKED")
                await asyncio.sleep(90)
                try:
                    handler = get_handler(ats_type, app_page, PROFILE,
                                          cv_path, config.RESUME_DOCX, cover_letter,
                                          creds.get("google_email", ""),
                                          creds.get("google_password", ""))
                    success = await handler.fill_and_submit()
                    if success:
                        self.tracker.mark_applied(job["job_id"])
                        return True
                except Exception:
                    pass
                self.tracker.update_status(job["job_id"], "CAPTCHA_BLOCKED", error_msg="CAPTCHA not solved in time")
                return False
            raise

        except Exception as e:
            self.tracker.mark_failed(job["job_id"], str(e))
            self._log(f"Error applying to {job['title']}: {e}", "error")
            return False

        finally:
            try:
                await app_page.close()
            except Exception:
                pass

    # ── LinkedIn Login ─────────────────────────────────────────────────────

    async def _linkedin_login(self, page, context, creds: dict) -> bool:
        """
        Login to LinkedIn. Tries:
        1. Restored session (browser_state.json)
        2. Sign in with Google
        3. Email / password fallback
        """
        await page.goto("https://www.linkedin.com/feed/", wait_until="domcontentloaded")
        await asyncio.sleep(2)

        if "feed" in page.url:
            self._log("LinkedIn: session already active.")
            return True

        self._log("LinkedIn: not logged in. Opening login page…")
        await page.goto("https://www.linkedin.com/login", wait_until="domcontentloaded")
        await asyncio.sleep(1)

        # ── Try Google sign-in ─────────────────────────────────────────────
        if creds.get("google_email"):
            self._log("LinkedIn: trying Sign in with Google…")
            google_ok = await try_google_signin_on_page(
                page, context,
                creds["google_email"],
                creds["google_password"],
            )
            if google_ok:
                await asyncio.sleep(3)
                if "feed" in page.url:
                    self._log("LinkedIn: logged in via Google.")
                    return True
                # Wait a bit longer
                try:
                    await page.wait_for_url("**/feed/**", timeout=15_000)
                    self._log("LinkedIn: logged in via Google.")
                    return True
                except PWTimeout:
                    self._log("LinkedIn: Google sign-in did not complete. Falling back to email/password…")

        # ── Fallback: email + password ─────────────────────────────────────
        if creds.get("linkedin_email") and creds.get("linkedin_password"):
            self._log("LinkedIn: using email/password…")
            await page.goto("https://www.linkedin.com/login", wait_until="domcontentloaded")
            await page.fill('input[name="session_key"]', creds["linkedin_email"])
            await page.fill('input[name="session_password"]', creds["linkedin_password"])
            await page.click('button[type="submit"]')

            try:
                await page.wait_for_url("**/feed/**", timeout=15_000)
                self._log("LinkedIn: logged in via email/password.")
                return True
            except PWTimeout:
                pass

        # ── Manual fallback ────────────────────────────────────────────────
        if "checkpoint" in page.url or "challenge" in page.url or "feed" not in page.url:
            self._log("⚠ LinkedIn requires manual action in the browser window.", "warning")
            self._log("Please complete login / verification. Waiting up to 5 minutes…")
            for _ in range(60):
                await asyncio.sleep(5)
                if "feed" in page.url:
                    self._log("LinkedIn: manual login complete.")
                    return True

        self._log(f"LinkedIn login failed. URL: {page.url}", "error")
        return False
