@echo off
title Job Agent - Run Once
echo ============================================================
echo   Job Agent v2 - Single Run (no GUI)
echo ============================================================
echo.

REM Set your Anthropic API key here if needed:
REM set ANTHROPIC_API_KEY=sk-ant-YOUR_KEY_HERE

python main.py --once
if errorlevel 1 (
    echo.
    echo [ERROR] Run failed. See logs\agent.log for details.
)
echo.
pause
