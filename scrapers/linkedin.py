"""
LinkedIn scraper using Playwright.
- Persistent login session (browser_state.json)
- Searches multiple queries × locations
- Filters out Easy Apply jobs
- Returns job dicts with title, company, location, linkedin_url, apply_url, description
"""

import asyncio
import logging
import re
import hashlib
from pathlib import Path
from typing import AsyncGenerator

from playwright.async_api import async_playwright, Page, Browser, BrowserContext, TimeoutError as PWTimeout

logger = logging.getLogger(__name__)


def _job_id(url: str) -> str:
    """Extract or hash a stable job ID from a LinkedIn URL."""
    m = re.search(r"/jobs/view/(\d+)", url)
    if m:
        return m.group(1)
    return hashlib.md5(url.encode()).hexdigest()[:16]


class LinkedInScraper:
    def __init__(self, config):
        self.config = config
        self.browser: Browser = None
        self.context: BrowserContext = None
        self.page: Page = None

    # ── Lifecycle ──────────────────────────────────────────────────────────

    async def start(self):
        pw = await async_playwright().start()
        self.browser = await pw.chromium.launch(
            headless=self.config.HEADLESS,
            slow_mo=self.config.SLOW_MO,
        )
        state_file = Path(self.config.BROWSER_STATE_FILE)
        if state_file.exists():
            logger.info("Loading saved browser session from %s", state_file)
            self.context = await self.browser.new_context(
                storage_state=str(state_file),
                viewport={"width": 1280, "height": 900},
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                ),
            )
        else:
            self.context = await self.browser.new_context(
                viewport={"width": 1280, "height": 900},
            )
        self.page = await self.context.new_page()

    async def close(self):
        if self.context:
            await self.context.storage_state(path=self.config.BROWSER_STATE_FILE)
            logger.info("Session saved.")
        if self.browser:
            await self.browser.close()

    # ── Login ──────────────────────────────────────────────────────────────

    async def login(self, email: str, password: str) -> bool:
        """Login if not already logged in via saved session."""
        await self.page.goto("https://www.linkedin.com/feed/", wait_until="domcontentloaded")
        await asyncio.sleep(2)

        if "feed" in self.page.url:
            logger.info("Already logged in (session restored).")
            return True

        logger.info("Logging in to LinkedIn…")
        await self.page.goto("https://www.linkedin.com/login", wait_until="domcontentloaded")
        await self.page.fill('input[name="session_key"]', email)
        await self.page.fill('input[name="session_password"]', password)
        await self.page.click('button[type="submit"]')

        try:
            await self.page.wait_for_url("**/feed/**", timeout=15_000)
            logger.info("Login successful.")
            await self.context.storage_state(path=self.config.BROWSER_STATE_FILE)
            return True
        except PWTimeout:
            # Check for CAPTCHA / 2FA
            if "checkpoint" in self.page.url or "challenge" in self.page.url:
                logger.warning("LinkedIn requires manual verification. Please solve it in the browser window.")
                input("Press ENTER after completing verification…")
                await self.context.storage_state(path=self.config.BROWSER_STATE_FILE)
                return True
            logger.error("Login failed. URL: %s", self.page.url)
            return False

    # ── Search & Scrape ────────────────────────────────────────────────────

    async def scrape_jobs(
        self,
        tracker,
        max_jobs: int = 100,
    ) -> AsyncGenerator[dict, None]:
        """
        Yields job dicts for all search_query × location combos.
        Skips Easy Apply, already-seen jobs, and jobs without an external apply URL.
        """
        yielded = 0
        for query in self.config.SEARCH_QUERIES:
            for location in self.config.SEARCH_LOCATIONS:
                if yielded >= max_jobs:
                    return
                async for job in self._search_one(query, location, tracker):
                    if yielded >= max_jobs:
                        return
                    yield job
                    yielded += 1

    async def _search_one(
        self, query: str, location: str, tracker
    ) -> AsyncGenerator[dict, None]:
        """Scrape one query+location combo."""
        encoded_q = query.replace(" ", "%20")
        encoded_l = location.replace(" ", "%20").replace(",", "%2C")
        # f_LF=f_AL filters to Easy Apply — we do NOT include it (we want non-easy-apply)
        url = (
            f"https://www.linkedin.com/jobs/search/"
            f"?keywords={encoded_q}&location={encoded_l}"
            f"&f_TPR=r86400"  # last 24 hours
            f"&sortBy=DD"     # date descending
        )
        logger.info("Searching: %s in %s", query, location)
        await self.page.goto(url, wait_until="domcontentloaded", timeout=self.config.PAGE_TIMEOUT)
        await asyncio.sleep(2)

        # Scroll to load more jobs
        for _ in range(3):
            await self.page.keyboard.press("End")
            await asyncio.sleep(1.5)

        # Collect job cards
        job_cards = await self.page.query_selector_all(
            "ul.jobs-search__results-list > li, "
            ".jobs-search-results__list-item, "
            ".job-card-container"
        )
        logger.info("Found %d job cards for '%s' in '%s'", len(job_cards), query, location)

        for card in job_cards:
            try:
                job = await self._extract_job_from_card(card, tracker)
                if job:
                    yield job
            except Exception as e:
                logger.debug("Card extraction error: %s", e)

    async def _extract_job_from_card(self, card, tracker) -> dict | None:
        """Click a card, extract metadata, return job dict or None."""
        # Get the job URL from the card
        link_el = await card.query_selector("a.job-card-list__title, a.job-card-container__link, a[href*='/jobs/view/']")
        if not link_el:
            return None

        href = await link_el.get_attribute("href") or ""
        if "/jobs/view/" not in href:
            return None

        # Make absolute
        if href.startswith("/"):
            href = "https://www.linkedin.com" + href.split("?")[0]

        job_id = _job_id(href)

        # Skip if already tracked
        if tracker.already_seen(job_id):
            return None

        # Check for Easy Apply badge BEFORE clicking
        easy_apply_badge = await card.query_selector(
            ".job-card-container__apply-method, "
            "[aria-label*='Easy Apply'], "
            ".jobs-apply-button--easy-apply"
        )
        if easy_apply_badge and self.config.SKIP_EASY_APPLY:
            logger.debug("Skipping Easy Apply: %s", href)
            return None

        # Open detail panel by clicking
        await card.click()
        await asyncio.sleep(1.5)

        # Extract detail pane
        title = await self._safe_inner_text(
            ".jobs-unified-top-card__job-title, h1.t-24"
        )
        company = await self._safe_inner_text(
            ".jobs-unified-top-card__company-name, .jobs-unified-top-card__subtitle-primary-grouping a"
        )
        job_location = await self._safe_inner_text(
            ".jobs-unified-top-card__bullet, .jobs-unified-top-card__workplace-type"
        )
        description = await self._safe_inner_text(
            ".jobs-description__content, .jobs-description-content__text"
        )

        # Check again for Easy Apply button in detail pane
        if self.config.SKIP_EASY_APPLY:
            apply_btn = await self.page.query_selector(
                "button.jobs-apply-button--easy-apply, "
                "button[aria-label*='Easy Apply']"
            )
            if apply_btn:
                logger.debug("Skipping Easy Apply (detail pane): %s", href)
                return None

        # Get the external apply URL
        apply_url = await self._get_apply_url()
        if not apply_url:
            logger.debug("No external apply URL found for %s", href)
            return None

        if not title or not company:
            return None

        return {
            "job_id": job_id,
            "title": title.strip(),
            "company": company.strip(),
            "location": job_location.strip() if job_location else "",
            "linkedin_url": href,
            "apply_url": apply_url,
            "description": description.strip() if description else "",
        }

    async def _get_apply_url(self) -> str:
        """Click 'Apply' to find the external URL, then come back."""
        try:
            btn = await self.page.query_selector(
                "button.jobs-apply-button:not(.jobs-apply-button--easy-apply)"
            )
            if not btn:
                return ""

            # Open in new tab
            async with self.context.expect_page() as new_page_info:
                await btn.click()
            new_page = await new_page_info.value
            await new_page.wait_for_load_state("domcontentloaded", timeout=10_000)
            apply_url = new_page.url
            await new_page.close()

            # Filter out LinkedIn-internal redirect pages
            if "linkedin.com/job-apply" in apply_url or not apply_url.startswith("http"):
                return ""

            return apply_url
        except Exception as e:
            logger.debug("_get_apply_url error: %s", e)
            return ""

    async def _safe_inner_text(self, selector: str) -> str:
        try:
            el = await self.page.query_selector(selector)
            return (await el.inner_text()).strip() if el else ""
        except Exception:
            return ""
