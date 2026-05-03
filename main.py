"""
Entry point. Run with: python main.py
Options:
  python main.py          → GUI mode (default)
  python main.py --cli    → Headless CLI mode (for scheduled tasks / servers)
  python main.py --once   → Run once immediately in CLI mode, then exit
"""

import argparse
import asyncio
import logging
import sys
from pathlib import Path

# Ensure project root is on path
sys.path.insert(0, str(Path(__file__).parent))

import config
from agent import JobAgent
from scheduler import DailyScheduler


def setup_logging():
    Path("logs").mkdir(exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
        handlers=[
            logging.FileHandler(config.LOG_FILE, encoding="utf-8"),
            logging.StreamHandler(sys.stdout),
        ],
    )


def run_gui():
    from ui.app import App
    agent = JobAgent()
    scheduler = DailyScheduler(agent) if config.SCHEDULE_ENABLED else None
    app = App(agent, scheduler)
    app.mainloop()


def run_cli_once():
    agent = JobAgent()
    asyncio.run(agent.run_daily())


def run_cli_daemon():
    agent = JobAgent()
    scheduler = DailyScheduler(agent)
    scheduler.start()
    print(f"Daemon running. Daily run at {config.SCHEDULE_HOUR:02d}:{config.SCHEDULE_MINUTE:02d}. Press Ctrl+C to stop.")
    try:
        import time
        while True:
            time.sleep(60)
    except KeyboardInterrupt:
        scheduler.stop()
        print("Stopped.")


if __name__ == "__main__":
    setup_logging()
    parser = argparse.ArgumentParser(description="Job Agent")
    parser.add_argument("--cli", action="store_true", help="Run as CLI daemon (no GUI)")
    parser.add_argument("--once", action="store_true", help="Run once and exit")
    args = parser.parse_args()

    if args.once:
        run_cli_once()
    elif args.cli:
        run_cli_daemon()
    else:
        run_gui()
