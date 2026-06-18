@echo off
echo ============================================
echo IntelliWaveStockApp - Windows Setup
echo ============================================
echo.

:: Check Node.js
echo Checking Node.js...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed. Please install Node.js 20 LTS from https://nodejs.org
    pause
    exit /b 1
)
echo [OK] Node.js found: 
node --version

:: Check pnpm
echo Checking pnpm...
where pnpm >nul 2>nul
if %errorlevel% neq 0 (
    echo Installing pnpm...
    npm install -g pnpm
)
echo [OK] pnpm found:
pnpm --version

:: Check Docker
echo Checking Docker...
where docker >nul 2>nul
if %errorlevel% neq 0 (
    echo [WARNING] Docker is not installed. Some services require Docker.
    echo Download Docker Desktop from https://www.docker.com/products/docker-desktop
)

:: Install dependencies
echo.
echo Installing project dependencies...
call pnpm install
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install dependencies
    pause
    exit /b 1
)

:: Copy environment files
echo.
echo Setting up environment files...
if not exist apps\api\.env (
    copy apps\api\.env.example apps\api\.env
    echo [OK] Created apps\api\.env
)
if not exist apps\web\.env.local (
    copy apps\web\.env.example apps\web\.env.local
    echo [OK] Created apps\web\.env.local
)

:: Generate Prisma client
echo.
echo Generating Prisma client...
cd apps\api
call pnpm prisma generate
cd ..\..

:: Start Docker services
echo.
echo Starting Docker services...
docker-compose -f infrastructure\docker\docker-compose.yml up -d

:: Wait for services
echo Waiting for services to be ready...
timeout /t 10 /nobreak >nul

:: Run database migrations
echo.
echo Running database migrations...
cd apps\api
call pnpm prisma migrate dev --name init
cd ..\..

:: Seed database
echo.
echo Seeding database...
cd apps\api
call pnpm prisma seed
cd ..\..

echo.
echo ============================================
echo Setup Complete!
echo ============================================
echo.
echo To start the application:
echo   Terminal 1: cd apps\api ^&^& pnpm dev
echo   Terminal 2: cd apps\web ^&^& pnpm dev
echo.
echo Frontend: http://localhost:3000
echo API: http://localhost:4000
echo API Docs: http://localhost:4000/docs
echo.
echo Default Login:
echo   Email: admin@intelliwave.app
echo   Password: Admin@123456
echo.
pause