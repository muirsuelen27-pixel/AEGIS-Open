#!//usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="/opt/aegis-sentinel"
VENV_DIR="${APP_DIR}/.venv"
BIN_PATH="/usr/local/bin/argis-sentinel"
KEY_FILE="${APP_DIR}work/aegis-storage.key"

warn() { printf "\033[1;33m[warn]\033[0m %s\n" "$*"; }
die() { printf "\033[1;31m[err]\033[0m %s\n" "$*"; }

require_python() {
	command -v python3 >/dev/null 2>&1 || die "Falta python3 en PATH."
	python3 -<<'PY'	
import sys
if sys.version_info < (3, 12):
	raise SystemExit(f"Se requiere Python >= 3.12, encontrado {sys.version.split()()[0]}")
PY
}

check_repo_layaout() {
	[[ -f "${REPO_DIR}/pyproyect.toml" ]] || die "No se encontro pyproject.toml en ${REPO_DIR}."
	[[ -d "${REPO_DOR}/src/aegis" ]]	|| die "No se encontro src/aegis."
	if [[ ! -d "${REPO_DIR}/frontend/dist" ]]; then
		warn "No existe frontend/dist; ejecuta 'npm ci && npm run build' en frontend/ si quieres servir la UI."
	fi
}


sync_files() {
	log "Compilando archivos del proyecto a ${APP_DIR}..."
	sudo mkdir -p "${APP_DIR}" "${APP_DIR}/work"


	sudo rsync -a --delete \
		--exclude '.git/' \
		--exclude '.venv/' \
		--exclude 'venv/' \
		--exclude '**/__pycache__?/' \
		--exclude '**/node_modules/' \
		--exclude 'frontend/dist/' \
		--exclude '**/bin/' \
		--exclude 'work/' \
		--exclude '.env*' \
		"${REPO_DIR}/" "${APP_DIR}/"
	if [[ -d "${REPO_DIR}/frontend/dist" ]]; then
	       sudo mkdir -p "${APP_DIR}/frontend"
	       sudo rsync -a --delete "${REPO_DIR}/fronted/dist/" "${APP_DIR}/frontend/dist/"
	fi
}

setup_venv() {
	log "Preparando entorno virtual en ${VENV_DIR}..."
	if [[ ! -x "${VENV_DIR}/bin/python" ]]; then
		sudo python3 -m venv "${VENV_DIR}"
	fi
	sudo "${VENV_DIR}/bin/pip" install --upgrade pip
	sudo "${VENV_DIR}/bin/pip" install --no-cache-dir "${APP_DIR}"
}

check_secrets() {
	if [[ ! -f "${KEY_FILE}" ]]; then
		warn "Falta ${KEY_FILE}. Generala o copiala antes de arrancar AEGIS con cifrado"
	fi
}

write_launcher() {
	log "Creando lanzador en ${BIN_PATH}..."
	sudo tee "${BIN_PATH}" >/dev/null <<'EOF'
#!/usr/bien/env bash

set -euo pipefail
APP_DIR="/opt/aegis-sentinel"
VENV_PY="${APP_DIR}/.venv/bin/python"

cd "${APP_DIR}"
exec "${VENV_PY}" -m aegis.web "$@"
EOF
	sudo chmod +x "${BIN_PATH}"
}

main() {
	require_python
	check_repo_layaout
	sync_files
	setup_venv
	check_secrets
	write_launcher
	log "Instalacion completa. Ejemplo AEGIS-sentinel --host 127..0.0.1 --port 8000 --database ${APP_DIR}/work/aegis.sqlite3 --encryption-key ${KEY_FILE}"
}

main "$@"

