"""
ATS auto-detection and handler routing.
"""

from playwright.async_api import Page

from .workday import WorkdayHandler
from .greenhouse import GreenhouseHandler
from .lever import LeverHandler
from .icims import ICIMSHandler
from .smartrecruiters import SmartRecruitersHandler
from .generic import GenericHandler


def detect_ats(url: str) -> str:
    """Return ATS name from URL."""
    url_lower = url.lower()
    if "myworkdayjobs.com" in url_lower or "workday.com" in url_lower:
        return "workday"
    if "greenhouse.io" in url_lower:
        return "greenhouse"
    if "lever.co" in url_lower:
        return "lever"
    if "icims.com" in url_lower:
        return "icims"
    if "smartrecruiters.com" in url_lower:
        return "smartrecruiters"
    if "taleo.net" in url_lower or "oraclecloud.com" in url_lower:
        return "taleo"
    if "successfactors.com" in url_lower:
        return "successfactors"
    if "bamboohr.com" in url_lower:
        return "bamboohr"
    if "jobvite.com" in url_lower:
        return "jobvite"
    return "generic"


def get_handler(ats_type: str, page: Page, profile: dict,
                resume_pdf: str, resume_docx: str,
                cover_letter: str = "",
                google_email: str = "",
                google_password: str = ""):
    """Factory: return the right handler for the given ATS."""
    mapping = {
        "workday":         WorkdayHandler,
        "greenhouse":      GreenhouseHandler,
        "lever":           LeverHandler,
        "icims":           ICIMSHandler,
        "smartrecruiters": SmartRecruitersHandler,
    }
    cls = mapping.get(ats_type, GenericHandler)
    return cls(page, profile, resume_pdf, resume_docx,
               cover_letter, google_email, google_password)
