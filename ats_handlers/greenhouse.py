"""
Greenhouse ATS handler — boards.greenhouse.io
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class GreenhouseHandler(BaseATSHandler):
    name = "greenhouse"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(1)

            await self._try_google_login()
            await asyncio.sleep(1)

            if await self._is_captcha_present():
                raise RuntimeError("CAPTCHA_DETECTED")

            p = self.profile

            # ── Basic Fields ───────────────────────────────────────────────
            await self._safe_fill("#first_name", p["first_name"])
            await self._safe_fill("#last_name", p["last_name"])
            await self._safe_fill("#email", p["email"])
            await self._safe_fill("#phone", p["phone"])

            # Location
            await self._safe_fill("input[name*='location' i]", f"{p['city']}, {p['state']}")

            # LinkedIn profile URL
            await self._safe_fill("input[name*='linkedin' i]", p["linkedin"])

            # ── Resume Upload ─────────────────────────────────────────────
            resume_input = await self.page.query_selector("input[name='resume'], input#resume")
            if resume_input:
                await resume_input.set_input_files(self.resume_pdf)
                await asyncio.sleep(1)
                logger.info("[Greenhouse] Resume uploaded.")

            # ── Cover Letter ──────────────────────────────────────────────
            if self.cover_letter:
                cl_input = await self.page.query_selector("input[name='cover_letter'], #cover_letter")
                if cl_input:
                    await cl_input.set_input_files(self.resume_pdf)  # Use resume as cover letter file
                ta = await self.page.query_selector("textarea[name*='cover' i]")
                if ta:
                    await ta.fill(self.cover_letter)

            # ── Custom Questions ──────────────────────────────────────────
            await self._fill_custom_questions()

            # ── Submit ────────────────────────────────────────────────────
            submit = await self.page.query_selector("input[type='submit'], button[type='submit']")
            if submit:
                await submit.click()
                await asyncio.sleep(3)
                page_text = (await self.page.inner_text("body")).lower()
                if any(x in page_text for x in ["thank you", "submitted", "received"]):
                    logger.info("[Greenhouse] Application submitted!")
                    return True
                logger.warning("[Greenhouse] Submit clicked but confirmation not found.")
                return True  # Assume success

            logger.error("[Greenhouse] No submit button found.")
            return False

        except RuntimeError:
            raise
        except Exception as e:
            logger.error("[Greenhouse] fill_and_submit error: %s", e)
            return False

    async def _fill_custom_questions(self):
        """Handle the custom question fields Greenhouse adds."""
        p = self.profile

        # Text fields
        inputs = await self.page.query_selector_all("input[type='text'], input[type='number']")
        for inp in inputs:
            label_text = await self._get_field_label(inp)
            label_low = label_text.lower()

            if "salary" in label_low or "compensation" in label_low:
                await inp.fill(p["desired_salary"])
            elif "linkedin" in label_low:
                await inp.fill(p["linkedin"])
            elif "phone" in label_low:
                await inp.fill(p["phone"])
            elif "website" in label_low or "portfolio" in label_low:
                await inp.fill(p.get("portfolio", ""))

        # Select / dropdown fields
        selects = await self.page.query_selector_all("select")
        for sel in selects:
            label_text = (await self._get_field_label(sel)).lower()
            if "sponsorship" in label_text:
                if p["requires_sponsorship"]:
                    await sel.select_option(label="Yes")
                else:
                    await sel.select_option(label="No")
            elif "authorized" in label_text:
                await sel.select_option(label="Yes")
            elif "gender" in label_text:
                try:
                    await sel.select_option(label=p.get("gender", "Decline to state"))
                except Exception:
                    pass
            elif "ethnicity" in label_text or "race" in label_text:
                try:
                    await sel.select_option(label="Decline to state")
                except Exception:
                    pass
            elif "veteran" in label_text:
                try:
                    await sel.select_option(label="I am not a protected veteran")
                except Exception:
                    pass

        # Radio buttons for work auth
        await self._handle_yes_no_radio("authorized to work", "Yes")
        if p["requires_sponsorship"]:
            await self._handle_yes_no_radio("sponsorship", "Yes")

    async def _get_field_label(self, element) -> str:
        """Get the label text for a form element."""
        try:
            el_id = await element.get_attribute("id") or ""
            if el_id:
                label = await self.page.query_selector(f"label[for='{el_id}']")
                if label:
                    return await label.inner_text()
            # Try parent label
            label = await element.evaluate_handle(
                "el => el.closest('label') || el.closest('.field')?.querySelector('label')"
            )
            if label:
                return await label.inner_text()
        except Exception:
            pass
        return ""
