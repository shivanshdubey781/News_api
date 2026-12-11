@echo off
cd /d "%~dp0"
echo Starting AI Service on http://127.0.0.1:8011 ...
"%~dp0.venv\Scripts\uvicorn.exe" app.main:app --reload --host 127.0.0.1 --port 8011

