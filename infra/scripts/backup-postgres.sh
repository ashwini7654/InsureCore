#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script for InsureCore.
# Required env: DATABASE_URL, BACKUP_ENCRYPTION_KEY
# Optional env: BACKUP_DIR (default ./backups), RETENTION_DAYS (default 14)

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "Error: DATABASE_URL must be set." >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "Error: BACKUP_ENCRYPTION_KEY must be set." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/insurecore_${TIMESTAMP}.sql.gz.enc"
SHA_FILE="${OUT_FILE}.sha256"

mkdir -p "${BACKUP_DIR}"
umask 077

pg_dump "${DATABASE_URL}" --no-owner --no-privileges \
  | gzip -9 \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "${OUT_FILE}"

sha256sum "${OUT_FILE}" > "${SHA_FILE}"
echo "Encrypted backup created: ${OUT_FILE}"

# Retention cleanup
find "${BACKUP_DIR}" -type f -name "insurecore_*.sql.gz.enc*" -mtime "+${RETENTION_DAYS}" -delete
echo "Retention cleanup completed (${RETENTION_DAYS} days)."
