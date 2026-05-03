"""
Built-in daily scheduler.
Runs the agent at the configured time every day without needing cron/Task Scheduler.
"""

import asyncio
import logging
import threading
from datetime import datetime, timedelta

import config

logger = logging.getLogger(__name__)


class DailyScheduler:
    def __init__(self, agent, ui_log_callback=None):
        self.agent = agent
        self.log_cb = ui_log_callback
        self._stop_event = threading.Event()
        self._thread = None
        self.next_run: datetime | None = None

    def _log(self, msg: str):
        logger.info(msg)
        if self.log_cb:
            self.log_cb(msg)

    def start(self):
        """Start the background scheduler thread."""
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()
        self._log(
            f"Scheduler started. Daily run at "
            f"{config.SCHEDULE_HOUR:02d}:{config.SCHEDULE_MINUTE:02d}."
        )

    def stop(self):
        self._stop_event.set()
        self._log("Scheduler stopped.")

    def run_now(self):
        """Trigger an immediate run in a background thread."""
        threading.Thread(target=self._run_sync, daemon=True).start()

    def _loop(self):
        while not self._stop_event.is_set():
            now = datetime.now()
            target = now.replace(
                hour=config.SCHEDULE_HOUR,
                minute=config.SCHEDULE_MINUTE,
                second=0, microsecond=0
            )
            if target <= now:
                target += timedelta(days=1)

            self.next_run = target
            wait_seconds = (target - now).total_seconds()
            self._log(f"Next run scheduled for {target.strftime('%Y-%m-%d %H:%M')}")

            # Sleep in 30-second chunks so we can respond to stop()
            slept = 0
            while slept < wait_seconds and not self._stop_event.is_set():
                chunk = min(30, wait_seconds - slept)
                self._stop_event.wait(chunk)
                slept += chunk

            if not self._stop_event.is_set():
                self._log("⏰ Scheduled run starting…")
                self._run_sync()

    def _run_sync(self):
        """Run the async agent in a new event loop (safe from a thread)."""
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            loop.run_until_complete(self.agent.run_daily())
        except Exception as e:
            self._log(f"Scheduled run error: {e}")
        finally:
            loop.close()
