# AEGIS 0.3 — Demo interactiva

## Arranque con Docker

Requiere Docker Engine o Docker Desktop funcionando:

```powershell
.\.venv\Scripts\python.exe -m aegis.crypto generate-key --output work/aegis-storage.key
docker compose up --build -d
```

Abrir http://localhost:8000 y crear la primera cuenta administradora al iniciar.
Detener con docker compose down. El puerto se publica solo en loopback.

## Arranque Windows sin Docker

```powershell
cd frontend
npm ci
npm run build
cd ..
.\start-app.ps1
```

Python debe estar instalado en .venv con `pip install -e ".[dev]"`.
El inicio local usa ahora https://localhost:8443; sigue la
[guía de HTTPS](https.md) para reconocer el certificado local en Windows.
Node 22 o superior se usa para compilar React. El servidor Python sirve
la compilación y la API en el mismo origen.

## Primer recorrido

1. Crea la cuenta administradora inicial: escribe el usuario, una contraseña de al menos 12 caracteres y su confirmación. Este formulario aparece tanto en `/` como en `/register` cuando todavía no existen cuentas. Después, desde el inicio de sesión, una persona puede registrarse como Analista; Administración puede crear cuentas con permisos de admin desde Cuentas.
2. En Servidores, registra la VM Ubuntu después de verificar su huella SSH.
3. Consulta eventos del servidor o importa un archivo JSON real desde Actividad.
4. Revisa los eventos y marca las alertas que ya investigaste.
5. Elige un análisis anterior en Historial, busca un host o filtra eventos.
6. Filtra la cola de alertas por estado, busca por host o regla y marca cada
   alerta como revisada o vuelve a abrirla.
7. Descarga el informe PDF para lectura y conserva también la exportación
   cifrada `.aegis` para almacenar los datos de forma protegida.

La interfaz admite pantallas móviles: la navegación se desplaza horizontalmente
y las herramientas y acciones de alertas se reorganizan en una columna.

## Organización

Si el navegador muestra una versión anterior del formulario, vuelve a compilar React,
reinicia `start-app.ps1` y recarga la página. Si `/register` devuelve `Not found`,
reinicia el servidor Python para que cargue las rutas nuevas. No borres la base de datos
ni la clave de cifrado para resolver un problema del formulario.

El PDF se genera desde el lote seleccionado e incluye métricas, estado de
revisión de alertas, eventos aceptados y registros rechazados. El archivo PDF
es legible sin descifrado: guárdalo y compártelo con cuidado. La exportación
`.aegis` sigue cifrada y requiere la clave local para abrirse.

- frontend/: React, estilos, Vite y lockfile.
- src/aegis/web.py: API HTTP y archivos estáticos.
- src/aegis/demo.py: motor de validación y detección compartido con CLI.
- src/aegis/storage.py: historial, cuentas, sesiones y auditoría en SQLite cifrada.
- src/aegis/agents/linux_ssh.py: consulta autenticada y de solo lectura a `journalctl`.
- src/aegis/crypto.py: claves locales e informes cifrados.
- dotnet/: contrato C#, serialización, productor de ejemplo y pruebas.
- fixtures/: datos ficticios compartidos.
- tests/: pruebas de Python y API.
- .github/workflows/: comprobaciones Python, C#, React y contenedor.

## Límites

Aplicación local. Mantén el servidor ligado a loopback: las cuentas locales no
añaden TLS y no convierten el servidor HTTP en un servicio apto para Internet.
La contraseña se guarda con scrypt; las sesiones aleatorias vencen en ocho
horas, los intentos fallidos activan un bloqueo temporal y las operaciones de
escritura requieren origen válido y token CSRF. Administración gestiona cuentas
y servidores; Analista consulta y revisa el laboratorio compartido.
La base SQLite completa y los informes descargados usan AES-256-GCM. La clave
se guarda fuera de la base, por defecto en `%USERPROFILE%\.aegis\storage.key`
(Windows) o `~/.aegis/storage.key` (Linux). Protege y respalda esa clave por
separado; si la pierdes, los datos no se pueden recuperar.
Los lotes se eliminan después de 30 días por defecto; se puede cambiar con
`--database`, `--encryption-key` y `--retention-days`.
Importaciones: máximo 2 MB y 5.000 registros. Solo schema_version entero 1.
La regla informa sobre al menos tres `login_failed` del mismo host dentro de
cinco minutos; no concluye que existe un ataque. Docker conserva los datos en
el volumen local `aegis-data` y lee la clave de `work/aegis-storage.key`.
Sigue siendo una herramienta local de laboratorio, no un sistema de producción. Consulta
[la guía de Ubuntu Server](./linux-server.md) antes de registrar una VM.

Para descifrar un informe exportado, crea la salida en una ubicación protegida
y usa la misma clave local:

```powershell
.\.venv\Scripts\python.exe -m aegis.crypto decrypt .\aegis-report-1.aegis `
  --output .\work\report.json `
  --key-file "$env:USERPROFILE\.aegis\storage.key"
```
La tipografía usa una fuente del sistema si no se puede cargar Google Fonts.
