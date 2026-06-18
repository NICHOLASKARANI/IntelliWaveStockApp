# IntelliWaveStockApp

## Enterprise SaaS ERP + AI Platform

### ⚡ Quick Start (Windows 11 Pro)

#### Prerequisites
- Node.js 20 LTS
- pnpm (install with `npm install -g pnpm`)
- Docker Desktop for Windows
- Git
- VS Code

#### Step 1: Clone & Setup

```powershell
# Clone the repository
git clone https://github.com/NICHOLASKARANI/intelliwavestockapp.git
cd intelliwavestockapp

# Install dependencies
pnpm install

# Copy environment files
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env.local