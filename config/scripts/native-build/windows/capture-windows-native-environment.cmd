@echo off
chcp 65001 >nul
call "%MIO_WINDOWS_VSDEVCMD%" -no_logo -arch=%MIO_WINDOWS_NATIVE_ARCH% -host_arch=%MIO_WINDOWS_NATIVE_ARCH%
if errorlevel 1 exit /b 1
echo MIO_WINDOWS_NATIVE_ENVIRONMENT
set
