$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir
Write-Host "Starting AI Service on http://127.0.0.1:8011 using project virtualenv..." -ForegroundColor Green
& "$scriptDir\.venv\Scripts\uvicorn.exe" app.main:app --reload --host 127.0.0.1 --port 8011

