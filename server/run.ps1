#!/usr/bin/env pwsh
# Create a venv, install requirements, and run the Flask app (PowerShell)

param(
    [switch] $Reinstall
)

Write-Host "Running server setup..."

if (-not (Test-Path -Path ".venv")) {
    python -m venv .venv
}

# Allow script to activate the venv for this process
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force

Write-Host "Activating virtual environment..."
. .\.venv\Scripts\Activate.ps1

Write-Host "Upgrading pip and installing requirements..."
python -m pip install --upgrade pip
if ($Reinstall) {
    pip install --upgrade --force-reinstall -r requirements.txt
} else {
    pip install -r requirements.txt
}

Write-Host "Starting Flask app on http://localhost:5000"
python app.py
