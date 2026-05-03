"""
iCIMS ATS handler — icims.com career portals
Common at: Celestica, Jabil, many large semiconductor companies
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class ICIMSHandler(BaseATSHandler):
    name = "icims"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=20_000)
            await asyncio.sleep(2)

            if await self._is_captcha_present():
                raise RuntimeError("CAPTCHA_DETECTED")

            # Some iCIMS portals require a "Continue as Guest" or "Create Profile"
            guest_btn = await self.page.query_selector(
                "a:has-text('Continue as Guest'), button:has-text('Continue as Guest')"
            )
            if guest_btn:
                await guest_btn.click()
                await asyncio.sleep(2)

            max_steps = 10
            for step in range(max_steps):
                logger.info("[iCIMS] Step %d", step + 1)
                await asyncio.sleep(1.5)

                if await self._is_captcha_present():
                    raise RuntimeError("CAPTCHA_DETECTED")

                body_text = (await self.page.inner_text("body")).lower()

                if any(x in body_text for x in ["thank you", "submitted", "application received"]):
                    logger.info("[iCIMS] Submitted!")
                    return True

                if "personal information" in body_text or "contact" in body_text:
                    await self._fill_personal()
                elif "resume" in body_text or "attachment" in body_text:
                    await self._upload_resume_icims()
                elif "experience" in body_text:
                    await self._fill_generic_questions()
                elif "education" in body_text:
                    await self._fill_generic_questions()
                else:
                    await self._fill_generic_questions()

                advanced = await self._click_next_icims()
                if not advanced:
                    break

            return False

        except RuntimeError:
            raise
        except Exception as e:
            logger.error("[iCIMS] error: %s", e)
            return False

    async def _fill_personal(self):
        p = self.profile
        mappings = {
            "input[id*='FirstName' i], input[name*='FirstName' i]": p["first_name"],
            "input[id*='LastName' i], input[name*='LastName' i]": p["last_name"],
            "input[id*='Email' i], input[name*='Email' i]": p["email"],
            "input[id*='Phone' i], input[name*='Phone' i]": p["phone"],
            "input[id*='City' i], input[name*='City' i]": p["city"],
            "input[id*='State' i], input[name*='State' i]": p["state_full"],
            "input[id*='Zip' i], input[name*='Zip' i]": p["zip"],
        }
        for sel_group, val in mappings.items():
            for sel in sel_group.split(", "):
                await self._safe_fill(sel.strip(), val)

        # Work authorization dropdowns
        auth_sel = await self.page.query_selector("select[id*='auth' i], select[id*='sponsor' i]")
        if auth_sel:
            try:
                await auth_sel.select_option(label="Yes")
            except Exception:
                pass

    async def _upload_resume_icims(self):
        file_input = await self.page.query_selector(
            "input[type='file'][id*='resume' i], input[type='file'][name*='resume' i], input[type='file']"
        )
        if file_input:
            await file_input.set_input_files(self.resume_pdf)
            await asyncio.sleep(2)
            logger.info("[iCIMS] Resume uploaded.")

    async def _fill_generic_questions(self):
        p = self.profile
        # Work auth radios
        await self._handle_yes_no_radio("authorized", "Yes")
        await self._handle_yes_no_radio("sponsorship", "Yes" if p["requires_sponsorship"] else "No")
        await self._handle_yes_no_radio("require sponsorship", "Yes" if p["requires_sponsorship"] else "No")

        # Text fields by label
        await self._fill_by_label("Desired Salary", p["desired_salary"])
        await self._fill_by_label("LinkedIn", p["linkedin"])

    async def _click_next_icims(self) -> bool:
        selectors = [
            "input[type='submit'][value*='Next' i]",
            "input[type='submit'][value*='Continue' i]",
            "button:has-text('Next')",
            "button:has-text('Continue')",
            "button:has-text('Submit Application')",
            "input[type='submit'][value*='Submit' i]",
            "a.iCIMS_Button:has-text('Next')",
        ]
        for sel in selectors:
            btn = await self.page.query_selector(sel)
            if btn:
                await btn.click()
                await asyncio.sleep(1)
                return True
        return False
