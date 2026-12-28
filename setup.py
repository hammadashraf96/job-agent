"""
First-time setup script.
Run once: python setup.py
"""

import os
import sys
import subprocess
from pathlib import Path


def run(cmd: list):
    print(f"  > {' '.join(cmd)}")
    result = subprocess.run(cmd, capture_output=False)
    if result.returncode != 0:
        print(f"    [WARN] Command returned {result.returncode}")


def main():
    print("=" * 60)
    print("  Job Agent — First-Time Setup")
    print("=" * 60)

    # 1. Install Python dependencies
    print("\n[1/5] Installing Python dependencies…")
    run([sys.executable, "-m", "pip", "install", "-r", "requirements.txt"])

    # 2. Install Playwright browsers
    print("\n[2/5] Installing Playwright Chromium browser…")
    run([sys.executable, "-m", "playwright", "install", "chromium"])

    # 3. Create data directories
    print("\n[3/5] Creating data directories…")
    for d in ["data", "logs", "data/cv_versions"]:
        Path(d).mkdir(parents=True, exist_ok=True)
        print(f"  Created: {d}/")

    # 4. Create credentials template
    creds_path = Path("data/credentials.csv")
    if not creds_path.exists():
        print("\n[4/5] Creating credentials template…")
        creds_path.write_text(
            "service,email,password\n"
            "linkedin,your_email@gmail.com,your_linkedin_password\n",
            encoding="utf-8"
        )
        print(f"  Created: {creds_path}")
        print("  ⚠  Edit data/credentials.csv with your LinkedIn email & password!")
    else:
        print("\n[4/5] credentials.csv already exists — skipping.")

    # Create the applicant profile (git ignores it)
    profile_path = Path("data/profile.json")
    if not profile_path.exists():
        profile_path.write_text(Path("data/profile.json.example").read_text(encoding="utf-8"), encoding="utf-8")
        print(f"  Created: {profile_path}  (fill in your details)")

    # 5. Check the Claude sign-in
    print("\n[5/5] Checking the Claude sign-in…")
    if os.getenv("ANTHROPIC_API_KEY"):
        print("  ✓ ANTHROPIC_API_KEY is set.")
    else:
        print("  ANTHROPIC_API_KEY is not set. Either sign in with Anthropic's CLI: ant auth login")
        print("  or set a key before running:")
        print("     Windows PowerShell: $env:ANTHROPIC_API_KEY = 'sk-ant-...'")
        print("     macOS or Linux:     export ANTHROPIC_API_KEY='sk-ant-...'")

    print("\n" + "=" * 60)
    print("  Setup complete!")
    print("  Next steps:")
    print("  1. Edit data/credentials.csv")
    print("  2. Edit data/profile.json (your details, resume paths)")
    print("  3. Edit config.py (search queries, schedule time, etc.)")
    print("  4. Run: python main.py")
    print("=" * 60)


if __name__ == "__main__":
    main()
    input("\nPress Enter to close…")
