@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0..\.." || exit /b 1
title 铃后 0.12.5 - 双机联测
echo 请将手机和电脑连接到同一个可信热点，并保持 Docker Desktop 运行。
echo 请只用虚构账号。此窗口提供 75 分钟联测，按 Ctrl+C 可提前停止。
echo 本轮密码在 %USERPROFILE%\.afterbell\afterbell-local\lesson-trial.json 中。不要分享这个文件。
echo.
if exist "%USERPROFILE%\.afterbell\afterbell-local\lesson-trial.json" (
  echo 已有联测文件，请先检查本机是否正在联测。无需重复启动。
  pause
  exit /b 1
)
call npm.cmd run android:prepare
if errorlevel 1 goto unavailable
call npm.cmd run android:trial
if errorlevel 1 goto unavailable
exit /b 0
:unavailable
echo 联测未启动。首次使用请先运行 npm.cmd ci 和 npm.cmd run api:install，再检查 Docker 和 docs\backend\android.md。
pause
exit /b 1
