@echo off
rem Double-click to start the Defense Matrix server and its Cloudflare link.
start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0launch.ps1"
