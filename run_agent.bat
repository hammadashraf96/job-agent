@echo off
title Job Agent - Running
echo ============================================================
echo   Job Agent v2
echo ============================================================
echo.

REM Set your Anthropic API key here if you haven't set it system-wide
REM Remove the REM below and replace with your actual key:
REM set ANTHROPIC_API_KEY=sk-ant-YOUR_KEY_HERE

REM Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Please install Python 3.10+
    pause
    exit /b 1
)

REM Launch GUI
python main.py
if errorlevel 1 (
    echo.
    echo [ERROR] Agent crashed. See error above.
    echo Check logs\agent.log for details.
    echo.
    pause
)
