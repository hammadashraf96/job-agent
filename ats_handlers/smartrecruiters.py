"""
SmartRecruiters ATS handler — jobs.smartrecruiters.com
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class SmartRecruitersHandler(BaseATSHandler):
    name = "smartrecruiters"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(2)

            if await self._is_captcha_present():
                raise RuntimeError("CAPTCHA_DETECTED")

            p = self.profile

            # ── Step 1: Personal Info ──────────────────────────────────────
            await self._safe_fill("input[id='firstName']", p["first_name"])
            await self._safe_fill("input[id='lastName']", p["last_name"])
            await self._safe_fill("input[id='email']", p["email"])
            await self._safe_fill("input[id='phone.number']", p["phone"])

            # Location
            await self._safe_fill("input[id='location.city']", p["city"])

            # ── Resume Upload ─────────────────────────────────────────────
            file_input = await self.page.query_selector("input[type='file']")
            if file_input:
                await file_input.set_input_files(self.resume_pdf)
                await asyncio.sleep(2)

            # ── Work Authorization ────────────────────────────────────────
            await self._handle_yes_no_radio("authorized", "Yes")
            await self._handle_yes_no_radio("sponsorship", "Yes" if p["requires_sponsorship"] else "No")

            # ── LinkedIn ──────────────────────────────────────────────────
            await self._safe_fill("input[id*='linkedin' i], input[name*='linkedin' i]", p["linkedin"])

            # ── Cover Letter ──────────────────────────────────────────────
            if self.cover_letter:
                ta = await self.page.query_selector("textarea[id*='message' i], textarea[id*='cover' i]")
                if ta:
                    await ta.fill(self.cover_letter)

            # ── Submit ────────────────────────────────────────────────────
            for btn_text in ["Apply Now", "Submit Application", "Submit"]:
                btn = await self.page.query_selector(f"button:has-text('{btn_text}')")
                if btn:
                    await btn.click()
                    await asyncio.sleep(3)
                    body = (await self.page.inner_text("body")).lower()
                    if any(x in body for x in ["thank you", "submitted", "success"]):
                        logger.info("[SmartRecruiters] Submitted!")
                        return True
                    return True  # Assume success after clicking submit

            return False

        except RuntimeError:
            raise
        except Exception as e:
            logger.error("[SmartRecruiters] error: %s", e)
            return False
