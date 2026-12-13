@echo off
setlocal EnableExtensions DisableDelayedExpansion
for /f "tokens=2 delims=:" %%C in ('chcp') do set "oldCP=%%C"
chcp 65001 >nul
pushd "%~dp0" || exit /b 1

set "result=1"
set "TREES_DEMO_SHOWCASE=1"
if not "%~2"=="" goto usage
if /i "%~1"=="--stop" goto stop
if /i "%~1"=="--check" goto launch
if not "%~1"=="" goto usage

:launch
echo [Trees X] 正在检查并启动后端、展厅和管理端，请稍候...
node.exe scripts\demo.mjs launch
if errorlevel 1 goto failed
if /i "%~1"=="--check" goto success
start "" "http://127.0.0.1:5181/admin"
start "" "http://127.0.0.1:5181/"
goto success

:stop
node.exe scripts\demo.mjs stop
if errorlevel 1 goto failed

:success
set "result=0"
goto done

:usage
echo 用法：%~nx0 [--check ^| --stop]
set "result=2"
goto done

:failed
echo [Trees X] 操作失败，请查看上面的提示。日志目录为 artifacts\demo。
if "%~1"=="" pause

:done
popd
if defined oldCP chcp %oldCP% >nul
exit /b %result%
