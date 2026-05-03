"""
Extracts plain text from resume PDF (and optionally DOCX).
Caches the result so Claude API calls are fast.
"""

import logging
from pathlib import Path

logger = logging.getLogger(__name__)

_cache: dict[str, str] = {}


def extract_pdf_text(path: str) -> str:
    if path in _cache:
        return _cache[path]
    try:
        import pdfplumber
        text_parts = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                t = page.extract_text()
                if t:
                    text_parts.append(t)
        result = "\n".join(text_parts)
        _cache[path] = result
        return result
    except Exception as e:
        logger.warning("pdfplumber failed (%s), falling back to pypdf2", e)
        try:
            import PyPDF2
            with open(path, "rb") as f:
                reader = PyPDF2.PdfReader(f)
                result = "\n".join(
                    page.extract_text() or "" for page in reader.pages
                )
            _cache[path] = result
            return result
        except Exception as e2:
            logger.error("PDF extraction failed: %s", e2)
            return ""


def extract_docx_text(path: str) -> str:
    if path in _cache:
        return _cache[path]
    try:
        from docx import Document
        doc = Document(path)
        result = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        _cache[path] = result
        return result
    except Exception as e:
        logger.error("DOCX extraction failed: %s", e)
        return ""


def get_resume_text(pdf_path: str, docx_path: str = "") -> str:
    """Returns the best available resume text."""
    text = extract_pdf_text(pdf_path)
    if not text and docx_path:
        text = extract_docx_text(docx_path)
    return text
