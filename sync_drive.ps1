# ============================================================
# sync_drive.ps1 — Sync selectivo a Google Drive
# Proyecto: EnSeñas / App_EnSeñas
#
# USO:
#   .\sync_drive.ps1              -> sync normal
#   .\sync_drive.ps1 -DryRun      -> simulacion (no sube nada)
#   .\sync_drive.ps1 -Verbose     -> muestra cada archivo
# ============================================================

param(
    [switch]$DryRun,
    [switch]$Verbose
)

# --- Configuracion ---
$LOCAL_PATH  = $PSScriptRoot
$REMOTE_NAME = "gdrive"
$REMOTE_PATH = "EnSeñas/App_EnSeñas"
$IGNORE_FILE = Join-Path $LOCAL_PATH ".rcloneignore"
$LOG_FILE    = Join-Path $LOCAL_PATH "sync_log.txt"

# --- Verificar rclone ---
if (-not (Get-Command rclone -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: rclone no encontrado. Instalalo con: winget install Rclone.Rclone" -ForegroundColor Red
    exit 1
}

# --- Construir comando ---
$args = @(
    "sync",
    $LOCAL_PATH,
    "${REMOTE_NAME}:${REMOTE_PATH}",
    "--filter-from", $IGNORE_FILE,
    "--log-file", $LOG_FILE,
    "--log-level", "INFO",
    "--stats", "30s",
    "--transfers", "4"
)

if ($DryRun)  { $args += "--dry-run" }
if ($Verbose) { $args += "--progress" }

# --- Ejecutar ---
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
Write-Host ""
Write-Host "[$timestamp] Iniciando sync (App_EnSeñas)..." -ForegroundColor Cyan
if ($DryRun) { Write-Host "  MODO: Simulacion (no sube nada)" -ForegroundColor Yellow }
Write-Host "  Local : $LOCAL_PATH"
Write-Host "  Drive : ${REMOTE_NAME}:${REMOTE_PATH}"
Write-Host "  Ignore: $IGNORE_FILE"
Write-Host ""

& rclone @args

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "[$timestamp] Sync completado exitosamente." -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "[$timestamp] Sync finalizo con errores (codigo: $LASTEXITCODE). Revisa $LOG_FILE" -ForegroundColor Red
}
