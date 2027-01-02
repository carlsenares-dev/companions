@echo off
rem What the app needs on this computer: .\figures.cmd check says whether it can be measured, .\figures.cmd first measures it, and so do the other plans. Each has a folder of its own, like figures-first.
rem It belongs into the folder that figures-pack.mjs makes. Further options are those of figures.mjs, like --out another-folder.
setlocal
cd /d "%~dp0"
if "%~1"=="" (
  echo .\figures.cmd check
  echo .\figures.cmd first   ^(or snow, modes, screens, many, rest^)
  exit /b 2
)
"%~dp0node.exe" desktop\tests\live\figures.mjs --app companions.exe --out figures-%~1 --take-the-screen --plan %*
