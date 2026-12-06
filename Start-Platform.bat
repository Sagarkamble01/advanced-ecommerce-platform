@echo off
cd /d "%~dp0"
title Maison Lumiere - Single-Click Launcher
echo Starting Maison Lumiere E-Commerce Platform...
node scripts\start-all.mjs
if errorlevel 1 (
  echo.
  echo Failed to start. Press any key to close.
  pause >nul
)
