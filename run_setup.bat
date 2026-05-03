@echo off
title Job Agent - First Time Setup
echo ============================================================
echo   Job Agent v2 - First Time Setup
echo ============================================================
echo.

REM Check Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found. Please install Python 3.10+ from python.org
    echo.
    pause
    exit /b 1
)

REM Run setup
python setup.py

echo.
echo ============================================================
echo   Setup finished. You can close this window.
echo ============================================================
pause
