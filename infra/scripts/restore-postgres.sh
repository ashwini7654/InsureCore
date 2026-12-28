#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL restore drill script for InsureCore.
# Usage: TARGET_DATABASE_URL=... BACKUP_ENCRYPTION_KEY=... ./restore-postgres.sh <backup_file.sql.gz.enc>

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <backup_file.sql.gz.enc>" >&2
  exit 1
fi

BACKUP_FILE="$1"
SHA_FILE="${BACKUP_FILE}.sha256"

if [[ ! -f "${BACKUP_FILE}" ]]; then
  echo "Error: Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

if [[ -z "${TARGET_DATABASE_URL:-}" ]]; then
  echo "Error: TARGET_DATABASE_URL must be set." >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "Error: BACKUP_ENCRYPTION_KEY must be set." >&2
  exit 1
fi

if [[ -f "${SHA_FILE}" ]]; then
  sha256sum -c "${SHA_FILE}"
else
  echo "Warning: Checksum file ${SHA_FILE} not found; skipping checksum verification." >&2
fi

openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in "${BACKUP_FILE}" \
  | gunzip \
  | psql "${TARGET_DATABASE_URL}" -v ON_ERROR_STOP=1

echo "Restore drill completed successfully into target database."
