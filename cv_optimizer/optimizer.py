"""
Claude-powered CV optimizer and cover letter generator.
"""

import json
import logging
import os
import re
import difflib
from pathlib import Path
from datetime import datetime

import anthropic

logger = logging.getLogger(__name__)


CV_OPTIMIZE_PROMPT = """You are a professional resume writer specializing in semiconductor and ATE engineering roles.

Given the original resume bullets and a job description, rewrite ONLY the bullet points under
"Work History" to better mirror the job description language, emphasize relevant skills, and
use metrics where possible. Do NOT fabricate experience. Do NOT change dates, company names,
or titles.

ORIGINAL RESUME:
{resume}

JOB DESCRIPTION:
{jd}

Return ONLY a JSON object with this structure:
{{
  "bullets": [
    {{"original": "...", "rewritten": "..."}}
  ],
  "keywords_added": ["keyword1", "keyword2"]
}}

Focus on: ATE tools mentioned in JD, programming languages, test methodologies, and industry buzzwords."""


COVER_LETTER_PROMPT = """You are a professional cover letter writer for semiconductor/ATE engineering roles.

Write a concise, compelling cover letter (3-4 paragraphs, ~250 words) for this candidate applying to this job.
Do NOT be generic. Reference specific tools, skills, and achievements from the resume.
Do NOT use phrases like "I am writing to apply" or "I would be a great fit".
End with a specific, confident call to action.

CANDIDATE PROFILE:
Name: {name}
Current Role: {current_title} at {current_company}
Skills: Python, C++, ATE (93K Verigy, T2K Advantest, Ultraflex), LabVIEW, root-cause analysis, test automation
Highlights: Increased throughput by 43%, ATE platform expertise, H1B sponsored

TARGET JOB:
Title: {job_title}
Company: {company}
Description: {jd}

Write the cover letter body (no headers/salutation needed, just the paragraphs):"""


class CVOptimizer:
    def __init__(self, api_key: str, model: str):
        self.client = anthropic.Anthropic(api_key=api_key)
        self.model = model

    def optimize_resume(self, resume_text: str, jd: str) -> dict:
        """
        Returns {"bullets": [...], "keywords_added": [...], "diff": "..."}
        """
        if not resume_text or not jd:
            return {}

        try:
            msg = self.client.messages.create(
                model=self.model,
                max_tokens=2000,
                messages=[{
                    "role": "user",
                    "content": CV_OPTIMIZE_PROMPT.format(
                        resume=resume_text[:3000],
                        jd=jd[:2000],
                    )
                }],
            )
            raw = msg.content[0].text.strip()
            m = re.search(r"\{.*\}", raw, re.DOTALL)
            if not m:
                return {}
            data = json.loads(m.group())

            # Build unified diff
            original_bullets = "\n".join(b["original"] for b in data.get("bullets", []))
            rewritten_bullets = "\n".join(b["rewritten"] for b in data.get("bullets", []))
            diff = "\n".join(difflib.unified_diff(
                original_bullets.splitlines(),
                rewritten_bullets.splitlines(),
                lineterm="",
                n=1,
            ))
            data["diff"] = diff
            return data

        except Exception as e:
            logger.error("CVOptimizer.optimize_resume error: %s", e)
            return {}

    def generate_cover_letter(self, profile: dict, job_title: str,
                               company: str, jd: str) -> str:
        """Returns a cover letter as a plain string."""
        try:
            msg = self.client.messages.create(
                model=self.model,
                max_tokens=600,
                messages=[{
                    "role": "user",
                    "content": COVER_LETTER_PROMPT.format(
                        name=profile["full_name"],
                        current_title=profile["current_title"],
                        current_company=profile["current_company"],
                        job_title=job_title,
                        company=company,
                        jd=jd[:2000],
                    )
                }],
            )
            return msg.content[0].text.strip()
        except Exception as e:
            logger.error("generate_cover_letter error: %s", e)
            return ""

    def save_cv_version(self, resume_docx_path: str, bullets: list,
                         company: str, title: str, output_dir: str) -> str:
        """
        Apply bullet rewrites to the DOCX and save a version.
        Returns the path to the saved file.
        """
        try:
            from docx import Document
            Path(output_dir).mkdir(parents=True, exist_ok=True)

            doc = Document(resume_docx_path)
            for para in doc.paragraphs:
                for bullet in bullets:
                    orig = bullet.get("original", "").strip()
                    rewrite = bullet.get("rewritten", "").strip()
                    if orig and orig in para.text:
                        # Preserve runs but replace text
                        if para.runs:
                            # Put all text in first run, clear rest
                            para.runs[0].text = rewrite
                            for run in para.runs[1:]:
                                run.text = ""
                        break

            slug = re.sub(r"[^\w]", "_", f"{company}_{title}")[:50]
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            out_path = Path(output_dir) / f"{slug}_{ts}.docx"
            doc.save(str(out_path))
            logger.info("CV version saved: %s", out_path)
            return str(out_path)

        except Exception as e:
            logger.error("save_cv_version error: %s", e)
            return ""
