AEGIS Sentinel
AEGIS Sentinel is a self-hosted security sentinel that stores its data in an encrypted SQLite database and exposes a local HTTP interface. It is designed to be installed on a single machine, run under a dedicated directory, and operated through a single command.

The rest of this document covers installing it, running it, and the things you need to know to keep it working.

Requirements
Linux (tested on Debian/Ubuntu and Fedora; macOS should work but is untested)

Python 3.12 or newer

rsync

sudo, unless you are running as root

Node 18+ and npm, only if you want to build the web frontend

Install the dependencies on Debian/Ubuntu:

bash
sudo apt install python3.12 python3.12-venv rsync
On Fedora:

bash
sudo dnf install python3.12 rsync
If your distribution does not ship Python 3.12 (Ubuntu 22.04, for example), install it from the deadsnakes PPA:

bash
sudo add-apt-repository ppa:deadsnakes/ppa
sudo apt update
sudo apt install python3.12 python3.12-venv
Check that python3 points to the right interpreter before you go further:

bash
python3 --version
Installation
Clone the repository and run the installer from its root:

bash
git clone https://github.com/<your-org>/aegis-sentinel.git
cd aegis-sentinel
./install.sh
Run it as your normal user. The installer invokes sudo only for the steps that need it, and skips it entirely if you are already root. Do not wrap it in sudo ./install.sh out of habit.

If the script is not executable:

bash
chmod +x install.sh
./install.sh
The installer does the following, in order:

Checks Python, rsync, and privileges.

Validates the repository layout.

Copies the project files to /opt/aegis-sentinel.

Creates a virtual environment at /opt/aegis-sentinel/.venv and installs the package into it.

Checks for the encryption key file.

Installs the aegis-sentinel launcher at /usr/local/bin/aegis-sentinel.

The installer is idempotent. Running it again is safe and does not touch the database or the key.

Building the frontend
If you want the web UI, build it before you run the installer:

bash
cd frontend
npm ci
npm run build
cd ..
The build output lands in frontend/dist and gets copied to /opt/aegis-sentinel/frontend/dist during installation. If you skip this step, the installer prints a warning and moves on; the API still works.

Generating the encryption key
The database is encrypted with a key you provide. On a fresh install, generate one before you start the service:

bash
sudo mkdir -p /opt/aegis-sentinel/work
openssl rand -base64 32 | sudo tee /opt/aegis-sentinel/work/aegis-storage.key >/dev/null
sudo chmod 0600 /opt/aegis-sentinel/work/aegis-storage.key
sudo chown "$USER":"$USER" /opt/aegis-sentinel/work/aegis-storage.key
Back this file up somewhere safe, separate from any database backup. Without it you cannot read the database, and there is no recovery path.

Running it
After installation, the launcher is on your PATH:

bash
aegis-sentinel \
  --host 127.0.0.1 \
  --port 8000 \
  --database /opt/aegis-sentinel/work/aegis.sqlite3 \
  --encryption-key /opt/aegis-sentinel/work/aegis-storage.key
Open http://127.0.0.1:8000 in a browser. Press Ctrl+C to stop.

A few things worth knowing about the launcher:

It changes into /opt/aegis-sentinel before running, so relative paths for --database and --encryption-key resolve from there, not from your shell's working directory. Use absolute paths to avoid surprises.

It uses the Python interpreter inside /opt/aegis-sentinel/.venv. Do not try to run the application with your system Python.

Running it as a systemd service
For anything other than local testing, run it under systemd. Create /etc/systemd/system/aegis-sentinel.service:

ini
[Unit]
Description=AEGIS Sentinel
After=network.target

[Service]
Type=simple
ExecStart=/usr/local/bin/aegis-sentinel \
    --host 127.0.0.1 \
    --port 8000 \
    --database /opt/aegis-sentinel/work/aegis.sqlite3 \
    --encryption-key /opt/aegis-sentinel/work/aegis-storage.key
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
Then enable and start it:

bash
sudo systemctl daemon-reload
sudo systemctl enable --now aegis-sentinel
sudo systemctl status aegis-sentinel
Logs go to the journal:

bash
sudo journalctl -u aegis-sentinel -f
If you would rather not run it as root, create a dedicated user first and add User= and Group= to the unit:

bash
sudo useradd --system --home /opt/aegis-sentinel --shell /usr/sbin/nologin aegis
sudo chown -R aegis:aegis /opt/aegis-sentinel/work
Command-line reference
text
aegis-sentinel [OPTIONS]

Options:
  --host HOST             Bind address (default: 127.0.0.1)
  --port PORT             Bind port    (default: 8000)
  --database PATH         Path to the encrypted SQLite database
  --encryption-key PATH   Path to the encryption key file
  -h, --help              Show help and exit
Run aegis-sentinel --help against the installed version for the authoritative list.

Upgrading
Pull the new code and re-run the installer:

bash
git pull
cd frontend && npm ci && npm run build && cd ..
./install.sh
The installer reuses the existing virtual environment, re-syncs the files, reinstalls the package, and refreshes the launcher. Anything under /opt/aegis-sentinel/work/ is left alone.

Restart the service if you run it under systemd:

bash
sudo systemctl restart aegis-sentinel
Uninstalling
bash
sudo systemctl disable --now aegis-sentinel
sudo rm -f /etc/systemd/system/aegis-sentinel.service
sudo rm -f /usr/local/bin/aegis-sentinel
sudo rm -rf /opt/aegis-sentinel
This deletes the database and the encryption key. Back both up first if there is any chance you will want the data later.

What lives where
text
/opt/aegis-sentinel/
├── .venv/                     virtual environment
├── frontend/dist/             built web UI, if you built it
├── src/aegis/                 application source
├── work/                      runtime data, preserved across upgrades
│   ├── aegis.sqlite3          encrypted database
│   └── aegis-storage.key      encryption key
└── pyproject.toml

/usr/local/bin/aegis-sentinel  launcher
Nothing outside work/ survives an upgrade intact, so keep runtime data there.

Troubleshooting
Falta python3 en PATH

Python 3 is not on your PATH. Install it and confirm with which python3.

Versión de Python insuficiente

Your python3 is older than 3.12. Install a newer one and make sure it is the one on your PATH.

Falta rsync en PATH

Install rsync for your distribution.

No se encontró pyproject.toml

You ran the installer from somewhere other than the repository root. cd into the repo and try again.

Falta la clave de cifrado

The key file does not exist. See "Generating the encryption key" above.

Address already in use

Something else is using port 8000. Pass a different --port, or find and stop the other process with ss -ltnp | grep 8000.

Blank page in the browser

The frontend was not built. Build it (see "Building the frontend"), re-run ./install.sh, and restart the service.

command not found: aegis-sentinel

The launcher is missing or not on your PATH. Check ls -l /usr/local/bin/aegis-sentinel. If it exists, run hash -r in your shell. If it does not, re-run the installer.

ModuleNotFoundError: aegis

The virtual environment did not get the package installed. Run:

bash
sudo /opt/aegis-sentinel/.venv/bin/python -m pip install /opt/aegis-sentinel
Security notes
Bind to 127.0.0.1 unless you know what you are doing. If you need to expose the service, put it behind a reverse proxy that terminates TLS and handles authentication.

The encryption key is the only thing standing between an attacker and your database. Keep it at 0600, owned by the service user, and backed up somewhere the database is not.

The database is encrypted at rest only. Application logs and core dumps can contain plaintext data. Treat them accordingly.

There is no telemetry. The application makes no outbound network connections on its own.
