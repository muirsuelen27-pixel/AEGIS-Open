# Conectar una VM Ubuntu Server

AEGIS puede consultar los resultados de autenticación de `sshd` mediante SSH.
El colector solo ejecuta una consulta fija y de solo lectura a `journalctl`;
no guarda contraseñas SSH, no modifica el servidor y no acepta comandos
remotos configurables. Empieza únicamente con una VM propia de laboratorio.

## 1. Preparar Ubuntu Server

En la consola de la VM:

```bash
sudo apt update
sudo apt install openssh-server
sudo systemctl enable --now ssh
ip -4 addr show
```

Anota la IP que la VM puede alcanzar desde Windows. Comprueba en la consola la
huella de host que se verificará desde el cliente:

```bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Para el primer laboratorio crea una cuenta separada para AEGIS. El grupo
`systemd-journal` permite leer el journal del sistema completo, así que úsalo
solo en esta VM de prueba:

```bash
sudo adduser aegis-reader
sudo usermod -aG systemd-journal aegis-reader
```

No agregues la cuenta a `sudo` ni a `root`.

## 2. Crear una clave SSH en Windows

En PowerShell:

```powershell
ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\aegis_linux_reader"
```

Usa una frase de paso. Copia el contenido de `aegis_linux_reader.pub` a
`/home/aegis-reader/.ssh/authorized_keys` en la VM y protege el archivo:

```bash
sudo install -d -m 700 -o aegis-reader -g aegis-reader /home/aegis-reader/.ssh
sudo install -m 600 -o aegis-reader -g aegis-reader /dev/null /home/aegis-reader/.ssh/authorized_keys
sudoedit /home/aegis-reader/.ssh/authorized_keys
```

Pega solo la clave pública. Nunca copies la clave privada a la VM, al proyecto,
a Git ni a AEGIS.

## 3. Verificar la huella SSH

En Windows, obtén la clave presentada por la IP de la VM:

```powershell
ssh-keyscan -t ed25519 192.168.1.50
```

Compara su huella con la mostrada desde la consola de Ubuntu en el paso 1.
Solo si coincide, agrega la línea a:
`$env:USERPROFILE\.ssh\known_hosts`. No habilites la aceptación automática de
claves desconocidas. AEGIS rechaza servidores que no estén en `known_hosts`.

## 4. Iniciar AEGIS y agregar la VM

Desde la raíz del proyecto:

```powershell
.\start-app.ps1
```

Abre http://127.0.0.1:8000, entra en **Servidores** y agrega:

- ID: `ubuntu-lab`
- Host: la IP de la VM
- Usuario: `aegis-reader`
- Puerto: `22`
- Clave privada: `~/.ssh/aegis_linux_reader` (o la ruta completa
  `C:\Users\<tu usuario>\.ssh\aegis_linux_reader`)

Al consultar el servidor, escribe la frase de paso de la clave. Solo se usa
para esa conexión; AEGIS no la conserva. La consulta se limita a la última hora
y se puede ajustar hasta un máximo de 24 horas desde la API.

El colector normaliza únicamente intentos SSH aceptados o fallidos. Guarda
acción, usuario, dirección de origen y método de autenticación; omite el texto
original de cada línea. Los eventos y el historial local quedan cifrados.

## Requisitos y límites

- Python requiere acceso de red al puerto SSH de la VM.
- El usuario necesita permiso de lectura del journal. La pertenencia a
  `systemd-journal` es amplia; en un servidor real debe sustituirse por una
  política de lectura más restringida antes de conectarlo.
- AEGIS requiere una cuenta local y permanece ligado a loopback por defecto.
  La autenticación no añade TLS: no lo publiques en una red ni en Internet.
- No uses datos de producción hasta revisar permisos, retención y requisitos de
  privacidad. Windows Server queda para una fase posterior.
- Los eventos remotos no se eliminan ni modifican. Las alertas son indicativas
  y siempre requieren revisión humana.

## Usar Docker

Docker requiere una clave independiente de la base de datos. Desde la raíz del
proyecto, créala una sola vez y conserva una copia protegida:

```powershell
.\.venv\Scripts\python.exe -m aegis.crypto generate-key --output work/aegis-storage.key
docker compose up --build -d
```

Compose monta la clave como secreto de solo lectura y guarda la base cifrada en
el volumen `aegis-data`. Respaldar la base sin la clave no permite recuperar
los informes; respaldar la clave junto a la base reduce la separación entre
ambas, así que guárdala en un lugar privado distinto.
