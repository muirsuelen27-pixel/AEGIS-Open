#!/usr/bin/env bash
#
# Instalador de AEGIS Sentinel
# Uso: ./install.sh
#
set -euo pipefail

# ─── Configuración ────────────────────────────────────────────────────────────
readonly REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly APP_DIR="/opt/aegis-sentinel"
readonly VENV_DIR="${APP_DIR}/.venv"
readonly BIN_PATH="/usr/local/bin/aegis-sentinel"
readonly WORK_DIR="${APP_DIR}/work"
readonly KEY_FILE="${WORK_DIR}/aegis-storage.key"
readonly MIN_PY="3.12"

# ─── Colores (solo si stdout es TTY) ──────────────────────────────────────────
if [[ -t 1 ]]; then
    readonly C_RESET=$'\033[0m'
    readonly C_BOLD=$'\033[1m'
    readonly C_BLUE=$'\033[1;34m'
    readonly C_GREEN=$'\033[1;32m'
    readonly C_YELLOW=$'\033[1;33m'
    readonly C_RED=$'\033[1;31m'
else
    readonly C_RESET="" C_BOLD="" C_BLUE="" C_GREEN="" C_YELLOW="" C_RED=""
fi

# ─── Helpers de log ───────────────────────────────────────────────────────────
log()  { printf '%s[info]%s %s\n' "${C_BLUE}"   "${C_RESET}" "$*"; }
ok()   { printf '%s[ ok ]%s %s\n' "${C_GREEN}"  "${C_RESET}" "$*"; }
warn() { printf '%s[warn]%s %s\n' "${C_YELLOW}" "${C_RESET}" "$*" >&2; }
die()  { printf '%s[err ]%s %s\n' "${C_RED}"    "${C_RESET}" "$*" >&2; exit 1; }

banner() {
    printf '%s%s\n' "${C_BOLD}" "${C_BLUE}"
    cat <<'EOF'
  ╔══════════════════════════════════════════════════════════╗
  ║                AEGIS Sentinel · Instalador               ║
  ╚══════════════════════════════════════════════════════════╝
EOF
    printf '%s\n' "${C_RESET}"
}

# ─── Validaciones previas ─────────────────────────────────────────────────────
require_python() {
    command -v python3 >/dev/null 2>&1 || die "Falta python3 en PATH."

    python3 - "${MIN_PY}" <<'PY' || die "Versión de Python insuficiente (requerido >= ${MIN_PY})."
import sys

min_req = tuple(int(x) for x in sys.argv[1].split("."))
cur     = sys.version_info[:3]

if cur < min_req:
    sys.stderr.write(
        f"Se requiere Python >= {sys.argv[1]}, encontrado {sys.version.split()[0]}\n"
    )
    sys.exit(1)
PY
    ok "Python $(python3 -c 'import sys; print(sys.version.split()[0])') detectado"
}

require_privileges() {
    if [[ "${EUID}" -eq 0 ]]; then
        SUDO=""
    else
        command -v sudo >/dev/null 2>&1 \
            || die "Se necesitan privilegios y sudo no está disponible. Ejecuta como root."
        SUDO="sudo"
    fi
}

require_rsync() {
    command -v rsync >/dev/null 2>&1 || die "Falta rsync en PATH (instálalo con 'apt install rsync')."
    ok "rsync disponible"
}

check_repo_layout() {
    [[ -f "${REPO_DIR}/pyproject.toml" ]] || die "No se encontró pyproject.toml en ${REPO_DIR}."
    [[ -d "${REPO_DIR}/src/aegis" ]]      || die "No se encontró src/aegis."

    if [[ ! -d "${REPO_DIR}/frontend/dist" ]]; then
        warn "No existe frontend/dist; ejecuta 'npm ci && npm run build' en frontend/ para servir la UI."
    fi
    ok "Layout del repositorio verificado"
}

# ─── Pasos de instalación ─────────────────────────────────────────────────────
sync_files() {
    log "Copiando archivos a ${APP_DIR}..."

    ${SUDO} mkdir -p "${APP_DIR}" "${WORK_DIR}"

    ${SUDO} rsync -a --delete \
        --exclude '.git/' \
        --exclude '.venv/' \
        --exclude 'venv/' \
        --exclude '**/__pycache__/' \
        --exclude '**/node_modules/' \
        --exclude 'frontend/dist/' \
        --exclude '**/bin/' \
        --exclude 'work/' \
        --exclude '.env' \
        --exclude '.env.*' \
        -- \
        "${REPO_DIR}/" "${APP_DIR}/"

    if [[ -d "${REPO_DIR}/frontend/dist" ]]; then
        ${SUDO} mkdir -p "${APP_DIR}/frontend/dist"
        ${SUDO} rsync -a --delete \
            "${REPO_DIR}/frontend/dist/" "${APP_DIR}/frontend/dist/"
    fi

    ok "Archivos sincronizados"
}

setup_venv() {
    log "Preparando entorno virtual en ${VENV_DIR}..."

    if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
        ${SUDO} python3 -m venv "${VENV_DIR}"
    fi

    ${SUDO} "${VENV_DIR}/bin/python" -m pip install --upgrade pip --quiet
    ${SUDO} "${VENV_DIR}/bin/python" -m pip install --no-cache-dir --quiet "${APP_DIR}"

    ok "Entorno virtual listo"
}

check_secrets() {
    if [[ ! -f "${KEY_FILE}" ]]; then
        warn "Falta la clave de cifrado: ${KEY_FILE}"
        warn "Genérala antes de arrancar AEGIS, p. ej.:"
        warn "  openssl rand -base64 32 | ${SUDO} tee ${KEY_FILE}"
    else
        ok "Clave de cifrado encontrada"
    fi
}

write_launcher() {
    log "Instalando lanzador en ${BIN_PATH}..."

    ${SUDO} tee "${BIN_PATH}" >/dev/null <<EOF
#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR}"
VENV_PY="\${APP_DIR}/.venv/bin/python"

cd "\${APP_DIR}"
exec "\${VENV_PY}" -m aegis.web "\$@"
EOF

    ${SUDO} chmod 0755 "${BIN_PATH}"
    ok "Lanzador instalado"
}

# ─── Resumen final ────────────────────────────────────────────────────────────
summary() {
    printf '\n%s%sInstalación completa%s\n\n' "${C_BOLD}" "${C_GREEN}" "${C_RESET}"
    cat <<EOF
  Directorio de la app : ${APP_DIR}
  Entorno virtual      : ${VENV_DIR}
  Lanzador             : ${BIN_PATH}
  Clave de cifrado     : ${KEY_FILE}

  Ejemplo de ejecución:

    aegis-sentinel \\
      --host 127.0.0.1 \\
      --port 8000 \\
      --database ${WORK_DIR}/aegis.sqlite3 \\
      --encryption-key ${KEY_FILE}
EOF
}

# ─── Main ─────────────────────────────────────────────────────────────────────
main() {
    banner
    require_python
    require_privileges
    require_rsync
    check_repo_layout
    sync_files
    setup_venv
    check_secrets
    write_launcher
    summary
}

main "$@"

