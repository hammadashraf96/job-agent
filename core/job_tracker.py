"""
SQLite-backed job tracker.
Status flow: NEW → SCREENED → APPROVED → CV_OPTIMIZED → APPLYING → APPLIED / FAILED / SKIPPED
"""

import sqlite3
import logging
from datetime import date, datetime
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

STATUSES = [
    "NEW", "SCREENED", "APPROVED", "CV_OPTIMIZED",
    "APPLYING", "APPLIED", "FAILED", "SKIPPED", "CAPTCHA_BLOCKED",
]


class JobTracker:
    def __init__(self, db_path: str = "data/jobs.db"):
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._create_tables()

    def _create_tables(self):
        self.conn.executescript("""
        CREATE TABLE IF NOT EXISTS jobs (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            job_id          TEXT UNIQUE,
            title           TEXT,
            company         TEXT,
            location        TEXT,
            linkedin_url    TEXT,
            apply_url       TEXT,
            ats_type        TEXT,
            description     TEXT,
            status          TEXT DEFAULT 'NEW',
            relevance_score REAL,
            score_reason    TEXT,
            cover_letter    TEXT,
            cv_version_path TEXT,
            applied_date    TEXT,
            error_msg       TEXT,
            created_at      TEXT DEFAULT (datetime('now')),
            updated_at      TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS daily_counts (
            run_date    TEXT PRIMARY KEY,
            applied     INTEGER DEFAULT 0,
            skipped     INTEGER DEFAULT 0,
            failed      INTEGER DEFAULT 0
        );

        CREATE TRIGGER IF NOT EXISTS jobs_updated_at
        AFTER UPDATE ON jobs
        BEGIN
            UPDATE jobs SET updated_at = datetime('now') WHERE id = NEW.id;
        END;
        """)
        self.conn.commit()

    # ── Insert / Update ───────────────────────────────────────────────────

    def upsert_job(self, job: dict) -> bool:
        """Insert a new job. Returns True if inserted, False if already exists."""
        try:
            self.conn.execute("""
                INSERT OR IGNORE INTO jobs
                    (job_id, title, company, location, linkedin_url, apply_url, description)
                VALUES
                    (:job_id, :title, :company, :location, :linkedin_url, :apply_url, :description)
            """, job)
            self.conn.commit()
            return self.conn.execute(
                "SELECT changes()"
            ).fetchone()[0] > 0
        except Exception as e:
            logger.error("upsert_job error: %s", e)
            return False

    def update_status(self, job_id: str, status: str, **kwargs):
        fields = {"status": status, **kwargs}
        set_clause = ", ".join(f"{k} = :{k}" for k in fields)
        fields["job_id"] = job_id
        self.conn.execute(
            f"UPDATE jobs SET {set_clause} WHERE job_id = :job_id", fields
        )
        self.conn.commit()

    def set_score(self, job_id: str, score: float, reason: str):
        self.update_status(job_id, "SCREENED",
                           relevance_score=score, score_reason=reason)

    def mark_applied(self, job_id: str):
        self.update_status(job_id, "APPLIED", applied_date=date.today().isoformat())
        self._bump_daily("applied")

    def mark_failed(self, job_id: str, error: str):
        self.update_status(job_id, "FAILED", error_msg=error)
        self._bump_daily("failed")

    def mark_skipped(self, job_id: str, reason: str = ""):
        self.update_status(job_id, "SKIPPED", error_msg=reason)
        self._bump_daily("skipped")

    # ── Queries ────────────────────────────────────────────────────────────

    def get_job(self, job_id: str) -> Optional[sqlite3.Row]:
        return self.conn.execute(
            "SELECT * FROM jobs WHERE job_id = ?", (job_id,)
        ).fetchone()

    def get_jobs_by_status(self, *statuses: str) -> list[sqlite3.Row]:
        placeholders = ",".join("?" * len(statuses))
        return self.conn.execute(
            f"SELECT * FROM jobs WHERE status IN ({placeholders}) ORDER BY relevance_score DESC",
            statuses,
        ).fetchall()

    def all_jobs(self) -> list[sqlite3.Row]:
        return self.conn.execute(
            "SELECT * FROM jobs ORDER BY created_at DESC"
        ).fetchall()

    def applied_today(self) -> int:
        today = date.today().isoformat()
        row = self.conn.execute(
            "SELECT applied FROM daily_counts WHERE run_date = ?", (today,)
        ).fetchone()
        return row["applied"] if row else 0

    def already_seen(self, job_id: str) -> bool:
        return self.conn.execute(
            "SELECT 1 FROM jobs WHERE job_id = ?", (job_id,)
        ).fetchone() is not None

    def stats(self) -> dict:
        rows = self.conn.execute(
            "SELECT status, COUNT(*) as cnt FROM jobs GROUP BY status"
        ).fetchall()
        return {r["status"]: r["cnt"] for r in rows}

    # ── Helpers ────────────────────────────────────────────────────────────

    def _bump_daily(self, column: str):
        today = date.today().isoformat()
        self.conn.execute(f"""
            INSERT INTO daily_counts (run_date, {column}) VALUES (?, 1)
            ON CONFLICT(run_date) DO UPDATE SET {column} = {column} + 1
        """, (today,))
        self.conn.commit()

    def close(self):
        self.conn.close()
