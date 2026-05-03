"""
Generic / fallback ATS handler for unknown or simple application forms.
Attempts a best-effort fill of common field patterns.
"""

import asyncio
import logging
from .base import BaseATSHandler

logger = logging.getLogger(__name__)


class GenericHandler(BaseATSHandler):
    name = "generic"

    async def fill_and_submit(self) -> bool:
        try:
            await self.page.wait_for_load_state("domcontentloaded", timeout=15_000)
            await asyncio.sleep(1.5)

            if await self._is_captcha_present():
                raise RuntimeError("CAPTCHA_DETECTED")

            p = self.profile

            # Map of (keywords in label/placeholder/name/id) → value
            FIELD_MAP = [
                (["first_name", "firstname", "first-name", "fname"], p["first_name"]),
                (["last_name", "lastname", "last-name", "lname"], p["last_name"]),
                (["full_name", "fullname", "full-name", "your name", "applicant_name"], p["full_name"]),
                (["email", "e-mail"], p["email"]),
                (["phone", "mobile", "telephone", "cell"], p["phone"]),
                (["linkedin", "linked-in"], p["linkedin"]),
                (["city"], p["city"]),
                (["state", "province"], p["state"]),
                (["zip", "postal"], p["zip"]),
                (["salary", "compensation", "expected_salary", "pay"], p["desired_salary"]),
                (["university", "school", "institution"], p["school"]),
                (["degree", "education_level"], p["degree"]),
                (["major", "field_of_study", "discipline"], p["major"]),
                (["graduation", "grad_year"], p["graduation_year"]),
                (["current_company", "employer", "current_employer"], p["current_company"]),
                (["current_title", "job_title", "position"], p["current_title"]),
                (["years_experience", "experience_years"], p["years_experience"]),
            ]

            inputs = await self.page.query_selector_all(
                "input[type='text'], input[type='email'], input[type='tel'], "
                "input[type='number'], input[type='url']"
            )

            for inp in inputs:
                hint = " ".join([
                    (await inp.get_attribute("name") or ""),
                    (await inp.get_attribute("id") or ""),
                    (await inp.get_attribute("placeholder") or ""),
                    (await inp.get_attribute("aria-label") or ""),
                ]).lower()

                current_val = await inp.input_value()
                if current_val:  # Already has a value
                    continue

                for keywords, value in FIELD_MAP:
                    if any(kw in hint for kw in keywords):
                        await inp.fill(value)
                        break

            # Textareas
            textareas = await self.page.query_selector_all("textarea")
            for ta in textareas:
                hint = " ".join([
                    (await ta.get_attribute("name") or ""),
                    (await ta.get_attribute("id") or ""),
                    (await ta.get_attribute("placeholder") or ""),
                    (await ta.get_attribute("aria-label") or ""),
                ]).lower()
                if "cover" in hint and self.cover_letter:
                    await ta.fill(self.cover_letter)
                elif "summary" in hint or "about" in hint:
                    await ta.fill(p["summary"])

            # File inputs
            file_inputs = await self.page.query_selector_all("input[type='file']")
            for fi in file_inputs:
                hint = " ".join([
                    (await fi.get_attribute("name") or ""),
                    (await fi.get_attribute("id") or ""),
                    (await fi.get_attribute("accept") or ""),
                ]).lower()
                if any(x in hint for x in ["resume", "cv", "pdf", ""]):
                    await fi.set_input_files(self.resume_pdf)
                    await asyncio.sleep(1)
                    break

            # Work auth
            await self._handle_yes_no_radio("authorized", "Yes")
            await self._handle_yes_no_radio("sponsorship", "Yes" if p["requires_sponsorship"] else "No")

            # Submit
            submit_selectors = [
                "button[type='submit']",
                "input[type='submit']",
                "button:has-text('Submit')",
                "button:has-text('Apply')",
                "button:has-text('Send Application')",
            ]
            for sel in submit_selectors:
                btn = await self.page.query_selector(sel)
                if btn:
                    is_disabled = await btn.get_attribute("disabled")
                    if not is_disabled:
                        await btn.click()
                        await asyncio.sleep(3)
                        logger.info("[Generic] Submit clicked.")
                        return True

            logger.warning("[Generic] No submit button found.")
            return False

        except RuntimeError:
            raise
        except Exception as e:
            logger.error("[Generic] error: %s", e)
            return False
