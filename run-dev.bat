@echo off
echo ============================================
echo IntelliWaveStockApp - Starting Development
echo ============================================
echo.

:: Start Docker services if not running
docker ps | findstr "intelliwave-postgres" >nul
if %errorlevel% neq 0 (
    echo Starting Docker services...
    docker-compose -f infrastructure\docker\docker-compose.yml up -d
    echo Waiting for services...
    timeout /t 8 /nobreak >nul
)

echo Starting API server (port 4000)...
start "IntelliWave API" cmd /k "cd apps\api && pnpm dev"

echo Starting Web frontend (port 3000)...
start "IntelliWave Web" cmd /k "cd apps\web && pnpm dev"

echo.
echo ============================================
echo Both servers are starting...
echo.
echo Frontend: http://localhost:3000
echo API: http://localhost:4000
echo API Docs: http://localhost:4000/docs
echo.
echo Close this window when done.
echo ============================================
pause