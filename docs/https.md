# HTTPS local y diagnóstico SSH

## Arranque

Desde la carpeta AEGIS, ejecuta `./start-https.ps1` y abre
https://localhost:8443. El script genera una única vez un certificado local
válido durante 90 días para localhost, 127.0.0.1 y ::1. Conserva los archivos
en `work/tls`, excluidos de Git y de la imagen Docker. No sobrescribe certificados.

HTTPS usa TLS 1.2 o superior y cookies de sesión Secure. Inicia sesión de nuevo
al cambiar de origen. El diseño React es el mismo.

`start-app.ps1` también inicia HTTPS. Para Docker, genera primero la clave de
almacenamiento como indica la guía de la demo y el certificado con
`python -m aegis.tls`; usa `docker compose -f compose.https.yaml up --build -d`.
No combines este archivo con el compose HTTP. El contenedor necesita sus propias
claves SSH y known_hosts montadas de solo lectura; las rutas Windows no existen
dentro del contenedor. El modo Docker HTTPS no se ha validado localmente.

## Confianza del certificado en Windows

El certificado local es autofirmado. Para que Windows y los navegadores que usan
su almacén lo reconozcan, el propietario del equipo puede ejecutar:

```powershell
Import-Certificate -FilePath .\work\tls\localhost.pem -CertStoreLocation Cert:\CurrentUser\Root
```

Esto confía únicamente en este certificado local, que no es una CA emisora.
AEGIS no modifica automáticamente la confianza de Windows. No es necesario
desactivar la validación de certificados. Reinicia el navegador después de importarlo.
Para otros equipos o un dominio real, proporciona un certificado emitido para
ese nombre con `--tls-cert` y `--tls-key`; este certificado solo cubre loopback.

## SSH

HTTPS cifra navegador → AEGIS. SSH cifra AEGIS → Linux; sus fallos se diagnostican
por separado. Agregar un servidor guarda su configuración. «Probar conexión»
verifica red, huella y autenticación sin ejecutar comandos ni guardar un análisis.
Consultar eventos requiere además permiso para leer el journal remoto.
«Editar» permite corregir host, puerto y usuario sin duplicar el servidor.
Durante la edición, una ruta de clave vacía conserva la clave existente.

- Host: usa una IP o nombre que resuelva desde el equipo donde corre Python.
  No introduzcas `http://`, `ssh://`, usuario@host ni el puerto dentro del host.
- Puerto: el puerto SSH de la VM o el puerto reenviado si VirtualBox usa NAT.
- Clave privada: ruta en el equipo de AEGIS, no una ruta dentro de Ubuntu.
  Vacía: se intenta el agente y las claves habituales de `~/.ssh`.
- Frase de la clave: desbloquea la clave privada; no es la contraseña del usuario Linux.
- Huella: verifica primero la clave del servidor y registra el host y puerto
  correctos en `~/.ssh/known_hosts`. Nunca se aceptan huellas desconocidas automáticamente.

Los errores distinguen nombre sin resolver, red/puerto, autenticación y huella
cambiada. Un resultado SSH correcto todavía no verifica permisos de `journalctl`.
