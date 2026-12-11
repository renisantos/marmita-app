#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DRIVE_ROOT=$(find "$HOME/Library/CloudStorage" -maxdepth 1 -name "GoogleDrive-*" | head -n 1)

if [ -z "$DRIVE_ROOT" ]; then
  echo "Erro: Pasta do Google Drive não encontrada em ~/Library/CloudStorage."
  exit 1
fi

BASE_DRIVE=""
for CANDIDATE in "O meu disco" "Meu Drive" "My Drive"; do
  if [ -d "$DRIVE_ROOT/$CANDIDATE" ]; then
    BASE_DRIVE="$DRIVE_ROOT/$CANDIDATE"
    break
  fi
done

if [ -z "$BASE_DRIVE" ]; then
  echo "Erro: Subpasta raiz do Drive não encontrada dentro de $DRIVE_ROOT."
  exit 1
fi

DEST_DIR="$BASE_DRIVE/03_DBAR_e_Software/01_Codigo_Fonte/marmita-app"
mkdir -p "$DEST_DIR"

rsync -av --delete \
  --exclude 'node_modules/' \
  --exclude 'dist/' \
  --exclude '.git/' \
  --exclude '.firebase/' \
  --exclude '.DS_Store' \
  "$PROJECT_DIR/" "$DEST_DIR/"

echo "Sincronização concluída: $DEST_DIR"
