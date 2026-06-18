#!/bin/bash
# ============================================================================
# INTELLIWAVESTOCKAPP - DATABASE BACKUP SCRIPT
# ============================================================================

set -euo pipefail

# Configuration
BACKUP_DIR="/backups/postgres"
RETENTION_DAYS=30
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/intelliwave_${TIMESTAMP}.sql.gz"
S3_BUCKET="s3://intelliwave-backups/database/"

# Load environment
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

echo "========================================="
echo "IntelliWaveStockApp - Database Backup"
echo "Started at: $(date)"
echo "========================================="

# Create backup directory
mkdir -p "${BACKUP_DIR}"

# Perform backup
echo "Creating backup: ${BACKUP_FILE}"
PGPASSWORD="${DATABASE_PASSWORD}" pg_dump \
    -h "${DATABASE_HOST:-localhost}" \
    -p "${DATABASE_PORT:-5432}" \
    -U "${DATABASE_USER:-postgres}" \
    -d "${DATABASE_NAME:-intelliwave}" \
    --no-owner \
    --no-acl \
    --format=custom \
    --compress=9 \
    --file="${BACKUP_FILE}"

BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
echo "Backup created: ${BACKUP_FILE} (${BACKUP_SIZE})"

# Upload to S3
if command -v aws &> /dev/null; then
    echo "Uploading to S3..."
    aws s3 cp "${BACKUP_FILE}" "${S3_BUCKET}${TIMESTAMP}/" --storage-class STANDARD_IA
    echo "S3 upload complete."
fi

# Cleanup old backups
echo "Cleaning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -name "intelliwave_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete

# Verify backup integrity
echo "Verifying backup integrity..."
pg_restore --list "${BACKUP_FILE}" > /dev/null 2>&1 && echo "Backup integrity: OK" || echo "Backup integrity: FAILED"

echo "Backup completed at: $(date)"
echo "========================================="