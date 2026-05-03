"""
Claude-powered job screener.
Scores JDs 1-10 against Hammad's resume, flags citizenship/clearance traps.
"""

import json
import logging
import re
from typing import Tuple

import anthropic

logger = logging.getLogger(__name__)


SCREENING_PROMPT = """You are a job-application screener. Given a candidate's resume and a job description, evaluate the fit.

CANDIDATE RESUME:
{resume}

JOB DESCRIPTION:
{jd}

Respond with ONLY a JSON object in this exact format:
{{
  "score": <integer 1-10>,
  "reason": "<one sentence why>",
  "citizenship_required": <true|false>,
  "clearance_required": <true|false>,
  "sponsorship_friendly": <true|false>,
  "skip": <true|false>,
  "skip_reason": "<why to skip, or empty string>"
}}

Scoring guide:
10 = near-perfect match (ATE/semiconductor test, same tools, Texas/San Jose)
7-9 = strong match, minor gaps
5-6 = partial match, significant reskilling needed
1-4 = poor fit

Set skip=true if:
- Job requires US citizenship / security clearance
- Role is completely unrelated (sales, marketing, finance)
- Level is too senior (Director/VP with no IC path)
- Explicitly states no sponsorship and no exceptions"""


class Screener:
    def __init__(self, api_key: str, model: str, resume_text: str):
        self.client = anthropic.Anthropic(api_key=api_key)
        self.model = model
        self.resume_text = resume_text

    def screen(self, job_description: str, title: str = "", company: str = "") -> Tuple[float, str, bool]:
        """
        Returns (score, reason, should_skip).
        should_skip=True means don't apply.
        """
        if not job_description or len(job_description) < 50:
            return 5.0, "No description available", False

        prompt = SCREENING_PROMPT.format(
            resume=self.resume_text[:3000],  # Truncate to save tokens
            jd=job_description[:3000],
        )

        try:
            msg = self.client.messages.create(
                model=self.model,
                max_tokens=400,
                messages=[{"role": "user", "content": prompt}],
            )
            raw = msg.content[0].text.strip()

            # Extract JSON even if wrapped in markdown
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            if not m:
                raise ValueError("No JSON in response")
            data = json.loads(m.group())

            score = float(data.get("score", 5))
            reason = data.get("reason", "")
            skip = bool(data.get("skip", False))
            if data.get("citizenship_required") or data.get("clearance_required"):
                skip = True
                reason = "Citizenship/clearance required. " + reason

            logger.info("[SCREEN] %s @ %s → score=%.1f skip=%s", title, company, score, skip)
            return score, reason, skip

        except Exception as e:
            logger.warning("Screening API error: %s", e)
            return 5.0, f"Screening error: {e}", False
