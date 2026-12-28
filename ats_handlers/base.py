"""
Abstract base class for all ATS handlers.
Each handler must implement `fill_and_submit()`.
"""

from abc import ABC, abstractmethod
from playwright.async_api import Page
import asyncio
import logging
import re

logger = logging.getLogger(__name__)

DECLINE = re.compile(r"decline|prefer not|not wish|don['’]t wish|do not want|don['’]t want|choose not", re.I)
CONFIRMED = re.compile(
    r"thank(s| you) for (applying|your (application|interest|submission))"
    r"|application (has been |was |is )?(successfully )?(submitted|received|sent)"
    r"|(received|submitted) your application|you(['’]ve| have) (successfully )?(applied|submitted)"
    r"|successfully submitted", re.I)


class BaseATSHandler(ABC):
    name: str = "base"

    def __init__(self, page: Page, profile: dict, resume_pdf: str,
                 resume_docx: str, cover_letter: str = "",
                 google_email: str = "", google_password: str = ""):
        self.page = page
        self.profile = profile
        self.resume_pdf = resume_pdf
        self.resume_docx = resume_docx
        self.cover_letter = cover_letter
        self.google_email = google_email
        self.google_password = google_password

    @abstractmethod
    async def fill_and_submit(self) -> bool:
        """
        Navigate through the application form, fill all fields, and submit.
        Returns True on success, False on failure.
        """
        ...

    # ── Google sign-in helper ───────────────────────────────────────────────

    async def _try_google_login(self) -> bool:
        """Check if the page has a Google sign-in button and use it."""
        if not self.google_email:
            return False
        try:
            from core.google_auth import try_google_signin_on_page
            ctx = self.page.context
            result = await try_google_signin_on_page(
                self.page, ctx,
                self.google_email, self.google_password
            )
            if result:
                logger.info("[%s] Signed in with Google", self.name)
            return result
        except Exception as e:
            logger.debug("_try_google_login error: %s", e)
            return False

    # ── Shared field helpers ────────────────────────────────────────────────

    async def _safe_fill(self, selector: str, value: str):
        try:
            el = await self.page.query_selector(selector)
            if el:
                await el.fill(value)
        except Exception as e:
            logger.debug("_safe_fill(%s): %s", selector, e)

    async def _safe_click(self, selector: str):
        try:
            el = await self.page.query_selector(selector)
            if el:
                await el.click()
        except Exception as e:
            logger.debug("_safe_click(%s): %s", selector, e)

    async def _safe_select(self, selector: str, value: str):
        try:
            el = await self.page.query_selector(selector)
            if el:
                await el.select_option(value)
        except Exception as e:
            logger.debug("_safe_select(%s): %s", selector, e)

    async def _upload_file(self, selector: str, path: str):
        try:
            el = await self.page.query_selector(selector)
            if el:
                await el.set_input_files(path)
        except Exception as e:
            logger.debug("_upload_file(%s): %s", selector, e)

    async def _fill_by_label(self, label_text: str, value: str):
        try:
            label = await self.page.query_selector(
                f"label:has-text('{label_text}')"
            )
            if label:
                for_attr = await label.get_attribute("for")
                if for_attr:
                    await self._safe_fill(f"#{for_attr}", value)
        except Exception as e:
            logger.debug("_fill_by_label(%s): %s", label_text, e)

    # ── Answers that come from the profile ──────────────────────────────────

    @property
    def authorized(self) -> str:
        return "Yes" if self.profile.get("authorized_to_work") else "No"

    @property
    def sponsorship(self) -> str:
        return "Yes" if self.profile.get("requires_sponsorship") else "No"

    async def _work_auth_radios(self):
        await self._handle_yes_no_radio("authorized", self.authorized)
        await self._handle_yes_no_radio("sponsorship", self.sponsorship)

    async def _choose(self, select, want: str):
        """Pick the option that says `want`; without one (or a match), the option that declines to answer."""
        try:
            options = [(await o.inner_text()).strip() for o in await select.query_selector_all("option")]
            low = (want or "").strip().lower()
            pick = low and next((o for o in options if o.lower() == low), None)
            pick = pick or next((o for o in options if DECLINE.search(o)), None)
            if pick:
                await select.select_option(label=pick)
        except Exception as e:
            logger.debug("_choose(%s): %s", want, e)

    async def _handle_yes_no_radio(self, question_fragment: str, answer: str):
        """Answer a radio question. An empty answer picks the option that declines, if there is one."""
        try:
            for box in await self.page.query_selector_all("fieldset, .question, [role='group']"):
                if question_fragment.lower() not in (await box.inner_text()).lower():
                    continue
                for label in await box.query_selector_all("label"):
                    text = (await label.inner_text()).strip()
                    first = re.match(r"\w*", text.lower()).group()
                    if (first == answer.lower()) if answer else DECLINE.search(text):
                        await label.click()
                        return
        except Exception as e:
            logger.debug("_handle_yes_no_radio: %s", e)

    async def _confirmed(self, seconds: int = 12) -> bool:
        """True only once the site itself says it has the application."""
        for _ in range(seconds):
            try:
                if CONFIRMED.search(await self.page.inner_text("body")):
                    return True
            except Exception:
                pass  # between two pages
            await asyncio.sleep(1)
        logger.warning("[%s] Submit clicked, but the site showed no confirmation. Check it by hand.", self.name)
        return False

    async def _is_captcha_present(self) -> bool:
        # A solved CAPTCHA stays on the page; its answer field is what changes
        for ta in await self.page.query_selector_all(
            "textarea[name='g-recaptcha-response'], textarea[name='h-captcha-response']"
        ):
            if await ta.input_value():
                return False
        signals = [
            "iframe[src*='recaptcha']",
            "iframe[src*='hcaptcha']",
            ".g-recaptcha",
            "[data-sitekey]",
            "iframe[title*='captcha' i]",
        ]
        for sel in signals:
            el = await self.page.query_selector(sel)
            if el:
                return True
        return False
