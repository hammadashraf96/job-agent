"""
Abstract base class for all ATS handlers.
Each handler must implement `fill_and_submit()`.
"""

from abc import ABC, abstractmethod
from playwright.async_api import Page
import logging

logger = logging.getLogger(__name__)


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

    async def _handle_yes_no_radio(self, question_fragment: str, answer: str):
        try:
            containers = await self.page.query_selector_all("fieldset, .question, [role='group']")
            for container in containers:
                text = await container.inner_text()
                if question_fragment.lower() in text.lower():
                    radio = await container.query_selector(
                        f"input[type='radio'][value*='{answer}' i]"
                    )
                    if radio:
                        await radio.click()
                        return
                    lbl = await container.query_selector(f"label:has-text('{answer}')")
                    if lbl:
                        await lbl.click()
                        return
        except Exception as e:
            logger.debug("_handle_yes_no_radio: %s", e)

    async def _is_captcha_present(self) -> bool:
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
