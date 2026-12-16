# AEGIS

## AEGIS Mobile 1.2.0 · Vista previa

[**Descargar APK Android ARM64 · 1.2.0 Preview (33,3 MB)**](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/releases/download/android-1.2.0-preview/AEGIS-1.2.0-preview-arm64.apk) · [SHA-256 y certificado](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/releases/tag/android-1.2.0-preview)

Se instala como AEGIS Preview. La firma es exclusiva de esta compilación. Futuras versiones podrían requerir desinstalarla y perder sus datos locales.

Revisá las alertas de tus servidores Linux desde el teléfono. Consultá tu resumen privado en la web o conectate al servidor HTTPS de tu equipo para explorar alertas y eventos.

[Iniciar sesión](https://aegis-sentinel-api.mathias-arayamuir.workers.dev/) · [Crear cuenta](https://aegis-sentinel-api.mathias-arayamuir.workers.dev/register) · [Descargas y firmas](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/releases) · [Sitio del proyecto](https://aegis-sentinel-web.pages.dev/es/)

**Android** · La vista previa abre Cloud en el navegador del dispositivo. La conexión directa al servidor requiere su propia cuenta local y la API móvil habilitada. Para consultar el resumen sin conexión marcá la opción de copia cifrada en ese navegador. El instalador de Windows sigue en 1.0 RC1.

[Seguí los lanzamientos](https://github.com/muirsuelen27-pixel/AEGIS-Downloads) con **Watch → Custom → Releases**. [Contanos qué mejorarías](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/issues) indicando dispositivo, versión y pasos para reproducir el problema. Omití credenciales y registros privados.


![Panel de alertas de AEGIS con datos de laboratorio](docs/images/alertas-demo.webp)

[Descarga gratuita para Windows](https://aegis-sentinel-web.pages.dev/es/download/) · [Comparte tu experiencia](https://github.com/muirsuelen27-pixel/AEGIS-Open/issues/1)
La web oficial está disponible en https://aegis-sentinel-web.pages.dev/es/. AEGIS se ejecuta localmente.

## Mascota oficial

**Armuir** es la mascota oficial de AEGIS. Su ilustración está disponible en
[`frontend/public/armuir.png`](frontend/public/armuir.png) para usarla en la
web, documentación y materiales del proyecto. El logotipo técnico de AEGIS se
mantiene como identidad principal de la plataforma.

Organización y siguiente tarea C#: [guía de desarrollo](docs/development.md).

HTTPS local y diagnóstico SSH: consulta [la guía de HTTPS](docs/https.md).
Inicia la versión cifrada con `./start-https.ps1` en https://localhost:8443.

## Edición local 1.0 RC1

Candidata a la primera versión oficial. Incluye centro de seguridad, gestión de
sesiones, cambio de contraseña, dos reglas de autenticación y nueva identidad
vectorial. Consulta [notas y validaciones pendientes](docs/release-1.0.md) y el
[modelo de seguridad y recuperación](SECURITY.md).

Interfaz React adaptable a móviles con búsqueda, filtros, inspección JSON,
historial local cifrado, revisión de alertas e importación de eventos Linux por
SSH. Genera informes PDF legibles y mantiene la exportación cifrada `.aegis`.

La aplicación nativa para iOS y Android vive en [mobile/README.md](mobile/README.md).
Incluye una demo local separada y conexión HTTPS con la API Python. Consulta allí
los pasos de instalación, el estado probado y las limitaciones de distribución.

**Distribución:** consulta https://aegis-sentinel-web.pages.dev/es/download/ para las versiones disponibles.
La vista previa de Android se distribuye mediante GitHub Releases. La app para iPhone físico aún requiere firma de Apple.

**Inicio local:** compilar frontend con npm ci y npm run build, después
ejecutar .\start-https.ps1 desde la raíz. Abrir https://127.0.0.1:8443.

**Docker:** crea primero la clave local como se explica en la
[guía de Ubuntu Server](docs/linux-server.md), luego ejecuta
`docker compose up --build -d`; abre http://localhost:8000.

Ver [guía de la demo React](docs/react-demo.md) para instalación, recorrido,
organización y límites. Esta versión es una demo local; no un servicio de producción.

**A**gent-based **E**vent **G**uardian for **I**nfrastructure **S**ecurity is a local-first learning project for defensive observability. It will collect explicitly authorized local telemetry, normalize it, evaluate simple detection rules, and present findings for human review.

## Scope for the first version

- Local development on Windows with Python.
- Read-only, user-authorized collection from sample data first.
- Clear event schemas, auditable rules, and human review of alerts.
- No offensive tooling, credential collection, system persistence mechanisms, exploitation, or autonomous remediation.

## Project map

```text
src/aegis/          Application package
  agents/           Sentinel agent interfaces and implementations
  core/             Shared domain models and orchestration
dotnet/             C# event-contract library and its tests
docs/               Architecture, agent roles, roadmap, Git workflow
tests/              Automated checks
```

Read [the architecture](docs/architecture.md), [Sentinel agent design](docs/sentinel-agents.md), and [the roadmap](docs/roadmap.md) before building features.

## Getting started

1. Install Python 3.12 or newer.
2. In VS Code, open `la carpeta del repositorio`.
3. Create a virtual environment: `py -3.12 -m venv .venv`.
4. Activate it in PowerShell: `.\.venv\Scripts\Activate.ps1`.
5. Install the project and development tools: `pip install -e ".[dev]"`.

The repository contains the event pipeline, C# contracts, a React dashboard and tests.
AEGIS solo consulta servidores Linux que agregues explícitamente y con una
clave SSH verificada; no lee el equipo Windows donde se ejecuta. No la expongas
a Internet.

## C# workspace

The C# solution is intentionally limited to the event contract shared by future
components. Open `Aegis.sln` in Visual Studio or VS Code and run:

```powershell
dotnet test
```

The C# library does not access the machine, collect telemetry, or make network
requests. It only defines and validates event data.




## Demo para Cloudflare Pages

[Configuración y API de ejemplo](cloudflare/README.md). La demo usa datos ficticios y funciona sin credenciales.
