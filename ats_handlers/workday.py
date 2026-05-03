"""
Workday ATS handler.
Covers: myworkdayjobs.com and company-custom Workday instances.
Flow: Contact Info → Work Experience → Education → Resume Upload → Application Questions → Review → Submit
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class WorkdayHandler(BaseATSHandler):
    name = "workday"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(2)

            # Try Google sign-in if there's a login wall
            await self._try_google_login()
            await asyncio.sleep(1)

            # Some Workday apps start with an "Apply" button
            apply_btn = await self.page.query_selector(
                "a[href*='apply'], button:has-text('Apply Now'), button:has-text('Apply for Job')"
            )
            if apply_btn:
                await apply_btn.click()
                await asyncio.sleep(2)

            # Loop through multi-step form
            max_steps = 12
            for step in range(max_steps):
                logger.info("[Workday] Step %d", step + 1)

                if await self._is_captcha_present():
                    raise RuntimeError("CAPTCHA_DETECTED")

                page_text = await self.page.inner_text("body")
                page_low = page_text.lower()

                if any(x in page_low for x in ["thank you", "application submitted", "successfully submitted"]):
                    logger.info("[Workday] Application submitted!")
                    return True

                # Fill sections based on detected content
                if "my contact information" in page_low or "contact information" in page_low:
                    await self._fill_contact()
                elif "my experience" in page_low or "work experience" in page_low:
                    await self._fill_experience()
                elif "education" in page_low:
                    await self._fill_education()
                elif "resume" in page_low or "cv" in page_low:
                    await self._upload_resume()
                elif "voluntary disclosures" in page_low or "eeo" in page_low:
                    await self._fill_eeo()
                else:
                    await self._fill_generic_questions()

                # Next / Continue
                advanced = await self._click_next()
                if not advanced:
                    logger.warning("[Workday] Could not advance past step %d", step + 1)
                    break

                await asyncio.sleep(2)

            return False

        except RuntimeError as e:
            raise
        except Exception as e:
            logger.error("[Workday] fill_and_submit error: %s", e)
            return False

    # ── Section Fillers ────────────────────────────────────────────────────

    async def _fill_contact(self):
        p = self.profile
        fields = {
            "input[data-automation-id='legalNameSection_firstName']": p["first_name"],
            "input[data-automation-id='legalNameSection_lastName']": p["last_name"],
            "input[data-automation-id='addressSection_addressLine1']": "",
            "input[data-automation-id='phone-number']": p["phone"],
            "input[data-automation-id='email']": p["email"],
        }
        for sel, val in fields.items():
            if val:
                await self._safe_fill(sel, val)

        # Address fields (generic)
        await self._safe_fill("input[data-automation-id='city']", p["city"])
        await self._safe_fill("input[data-automation-id='state']", p["state_full"])

        # Work authorization
        await self._handle_work_auth()

    async def _handle_work_auth(self):
        p = self.profile
        # "Are you legally authorized to work in the US?"
        await self._handle_yes_no_radio("authorized to work", "Yes")
        # "Will you now or in the future require sponsorship?"
        if p["requires_sponsorship"]:
            await self._handle_yes_no_radio("sponsorship", "Yes")
        else:
            await self._handle_yes_no_radio("sponsorship", "No")

    async def _fill_experience(self):
        # Workday pre-populates from resume upload sometimes; just answer questions
        await self._fill_generic_questions()

    async def _fill_education(self):
        p = self.profile
        await self._safe_fill("input[data-automation-id='school']", p["school"])
        await self._safe_fill("input[data-automation-id='degree']", p["degree"])
        await self._safe_fill("input[data-automation-id='fieldOfStudy']", p["major"])

    async def _upload_resume(self):
        # Click "Upload" / "Attach" button
        upload_btn = await self.page.query_selector(
            "button[aria-label*='upload' i], button:has-text('Upload'), "
            "button:has-text('Attach'), label[for*='resume' i]"
        )
        if upload_btn:
            await upload_btn.click()
            await asyncio.sleep(1)

        # Set file on hidden input
        file_input = await self.page.query_selector(
            "input[type='file'][accept*='pdf' i], input[type='file']"
        )
        if file_input:
            await file_input.set_input_files(self.resume_pdf)
            await asyncio.sleep(2)
            logger.info("[Workday] Resume uploaded.")
        else:
            logger.warning("[Workday] No file input found for resume.")

    async def _fill_eeo(self):
        p = self.profile
        # Gender
        gender_map = {"Male": ["male", "man"], "Female": ["female", "woman"]}
        for sel, variants in gender_map.items():
            if p.get("gender", "").lower() in [v.lower() for v in variants]:
                for v in variants:
                    lbl = await self.page.query_selector(f"label:has-text('{v.capitalize()}')")
                    if lbl:
                        await lbl.click()
                        break

        # Ethnicity (just choose "Decline to state" to be safe)
        decline = await self.page.query_selector(
            "label:has-text('Decline'), label:has-text('I do not wish'), option:has-text('Decline')"
        )
        if decline:
            await decline.click()

        # Veteran / Disability
        await self._handle_yes_no_radio("veteran", "No")
        await self._handle_yes_no_radio("disability", "No")

    async def _fill_generic_questions(self):
        """Fill any short-answer / yes-no questions on the current page."""
        p = self.profile

        # Text inputs — fill by placeholder or label
        answer_map = {
            "salary": p["desired_salary"],
            "linkedin": p["linkedin"],
            "phone": p["phone"],
            "city": p["city"],
            "zip": p["zip"],
        }
        all_inputs = await self.page.query_selector_all("input[type='text'], input[type='number']")
        for inp in all_inputs:
            placeholder = (await inp.get_attribute("placeholder") or "").lower()
            aria_label = (await inp.get_attribute("aria-label") or "").lower()
            hint = placeholder + " " + aria_label
            for kw, val in answer_map.items():
                if kw in hint:
                    await inp.fill(val)
                    break

        # Cover letter textarea
        if self.cover_letter:
            ta = await self.page.query_selector(
                "textarea[aria-label*='cover' i], textarea[placeholder*='cover' i], "
                "textarea[data-automation-id*='cover' i]"
            )
            if ta:
                await ta.fill(self.cover_letter)

    async def _click_next(self) -> bool:
        """Click Next / Save and Continue / Review button. Returns True if clicked."""
        selectors = [
            "button[data-automation-id='bottom-navigation-next-button']",
            "button[aria-label='Save and Continue']",
            "button:has-text('Next')",
            "button:has-text('Continue')",
            "button:has-text('Save and Continue')",
            "button:has-text('Review')",
            "button:has-text('Submit')",
            "button[data-automation-id='bottom-navigation-footer-button']",
        ]
        for sel in selectors:
            btn = await self.page.query_selector(sel)
            if btn:
                is_disabled = await btn.get_attribute("disabled")
                if is_disabled:
                    continue
                await btn.click()
                await asyncio.sleep(1)
                return True
        return False
