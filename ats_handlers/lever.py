"""
Lever ATS handler — jobs.lever.co
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class LeverHandler(BaseATSHandler):
    name = "lever"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(1)

            await self._try_google_login()
            await asyncio.sleep(1)

            if await self._is_captcha_present():
                raise RuntimeError("CAPTCHA_DETECTED")

            p = self.profile

            # ── Personal Info ──────────────────────────────────────────────
            await self._safe_fill("input[name='name']", p["full_name"])
            await self._safe_fill("input[name='email']", p["email"])
            await self._safe_fill("input[name='phone']", p["phone"])
            await self._safe_fill("input[name='org']", p["current_company"])
            await self._safe_fill("input[name='urls[LinkedIn]']", p["linkedin"])

            # Location
            await self._safe_fill("input[name='location']", f"{p['city']}, {p['state']}")

            # ── Resume Upload ─────────────────────────────────────────────
            file_input = await self.page.query_selector("input[type='file'][name='resume']")
            if file_input:
                await file_input.set_input_files(self.resume_pdf)
                await asyncio.sleep(1)
                logger.info("[Lever] Resume uploaded.")

            # ── Cover Letter / Comments ───────────────────────────────────
            if self.cover_letter:
                ta = await self.page.query_selector("textarea[name='comments']")
                if ta:
                    await ta.fill(self.cover_letter)

            # ── Custom Questions ──────────────────────────────────────────
            await self._fill_custom_questions()

            # ── EEO ───────────────────────────────────────────────────────
            await self._fill_eeo()

            # ── Submit ────────────────────────────────────────────────────
            submit = await self.page.query_selector(
                "button[type='submit']:has-text('Submit'), "
                "input[type='submit']"
            )
            if submit:
                await submit.click()
                await asyncio.sleep(3)
                page_text = (await self.page.inner_text("body")).lower()
                if any(x in page_text for x in ["thank you", "submitted", "received", "application"]):
                    logger.info("[Lever] Application submitted!")
                    return True

            logger.error("[Lever] No submit button found.")
            return False

        except RuntimeError:
            raise
        except Exception as e:
            logger.error("[Lever] fill_and_submit error: %s", e)
            return False

    async def _fill_custom_questions(self):
        """Lever custom application questions."""
        p = self.profile
        cards = await self.page.query_selector_all(".application-question, .custom-question")
        for card in cards:
            try:
                label_el = await card.query_selector("label, .question-label")
                label_text = (await label_el.inner_text()).lower() if label_el else ""

                inp = await card.query_selector("input[type='text'], input[type='number']")
                ta = await card.query_selector("textarea")
                select = await card.query_selector("select")

                if select:
                    if "sponsorship" in label_text:
                        await select.select_option(label="Yes" if p["requires_sponsorship"] else "No")
                    elif "authorized" in label_text:
                        await select.select_option(label="Yes")
                elif inp:
                    if "salary" in label_text:
                        await inp.fill(p["desired_salary"])
                    elif "linkedin" in label_text:
                        await inp.fill(p["linkedin"])
                elif ta:
                    if "cover" in label_text and self.cover_letter:
                        await ta.fill(self.cover_letter)

            except Exception as e:
                logger.debug("[Lever] custom question error: %s", e)

    async def _fill_eeo(self):
        """Handle Lever's EEO section if present."""
        try:
            eeo_section = await self.page.query_selector(".eeoc-module, [data-qa='eeoc']")
            if not eeo_section:
                return
            # Just decline all EEO fields
            declines = await eeo_section.query_selector_all(
                "option:has-text('Decline'), option:has-text('I do not wish')"
            )
            for d in declines:
                parent_select = await d.evaluate_handle("el => el.closest('select')")
                if parent_select:
                    await parent_select.select_option(label=await d.inner_text())
        except Exception as e:
            logger.debug("[Lever] _fill_eeo error: %s", e)
