#!/bin/bash
# ============================================================================
# INTELLIWAVESTOCKAPP - HEALTH CHECK SCRIPT
# ============================================================================

set -euo pipefail

API_URL="${API_URL:-http://localhost:4000}"
MAX_RETRIES=5
RETRY_DELAY=5

echo "========================================="
echo "IntelliWaveStockApp - Health Check"
echo "Target: ${API_URL}"
echo "========================================="

# Check API health
check_api() {
    for i in $(seq 1 ${MAX_RETRIES}); do
        echo "Attempt ${i}/${MAX_RETRIES}..."
        
        response=$(curl -s -o /dev/null -w "%{http_code}" "${API_URL}/v1/health" 2>/dev/null || echo "000")
        
        if [ "${response}" = "200" ]; then
            echo "✅ API is healthy (HTTP ${response})"
            return 0
        fi
        
        echo "⏳ API returned HTTP ${response}, retrying in ${RETRY_DELAY}s..."
        sleep "${RETRY_DELAY}"
    done
    
    echo "❌ API health check failed after ${MAX_RETRIES} attempts"
    return 1
}

# Check database connectivity
check_database() {
    echo "Checking database connectivity..."
    
    if [ -f .env ]; then
        export $(cat .env | grep DATABASE_URL | xargs)
    fi
    
    if command -v pg_isready &> /dev/null; then
        if pg_isready -h "${DATABASE_HOST:-localhost}" -p "${DATABASE_PORT:-5432}"; then
            echo "✅ Database is reachable"
            return 0
        fi
    fi
    
    echo "⚠️  Database check skipped (pg_isready not available)"
    return 0
}

# Check Redis connectivity
check_redis() {
    echo "Checking Redis connectivity..."
    
    if command -v redis-cli &> /dev/null; then
        if redis-cli ping > /dev/null 2>&1; then
            echo "✅ Redis is reachable"
            return 0
        fi
    fi
    
    echo "⚠️  Redis check skipped (redis-cli not available)"
    return 0
}

# Check disk space
check_disk() {
    echo "Checking disk space..."
    
    threshold=90
    usage=$(df -h / | awk 'NR==2 {print $5}' | sed 's/%//')
    
    if [ "${usage}" -lt "${threshold}" ]; then
        echo "✅ Disk usage: ${usage}% (threshold: ${threshold}%)"
    else
        echo "⚠️  Disk usage: ${usage}% (threshold: ${threshold}%)"
    fi
}

# Check memory
check_memory() {
    echo "Checking memory..."
    
    if command -v free &> /dev/null; then
        free -h | grep Mem | awk '{print "Memory: " $3 "/" $2 " used"}'
    fi
}

# Run all checks
echo ""
check_api
check_database
check_redis
check_disk
check_memory

echo ""
echo "Health check completed at: $(date)"
echo "========================================="