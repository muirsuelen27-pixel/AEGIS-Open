# Demo local C# → Python

Desde la raíz de AEGIS, ejecutar en PowerShell:

```powershell
.\run-demo.ps1
```

Abrir después work/demo/index.html en el navegador. El informe completo está cifrado en `work/demo/report.aegis`; `index.html`
solo muestra un resumen. Cada ejecución reemplaza esos resultados de demo.
Para descifrar el JSON, usa `python -m aegis.crypto decrypt` con la clave local.

El productor de ejemplo C# crea eventos de prueba usando el EventRecord compartido.
Python valida tipos, versión 1, campos requeridos y fecha con zona horaria,
conserva los errores por índice y aplica AEGIS-AUTH-001 a login_failed.
La alerta es informativa: un login fallido por sí solo no demuestra un ataque.
El informe cifrado incluye fuente, hora de procesamiento, eventos, rechazos y alertas.

Para procesar un JSON exportado por vuestra parte C#:

```powershell
.\.venv\Scripts\python.exe -m aegis.demo ruta/al/archivo.json
```

Se acepta un objeto o una lista de objetos con los siete campos del contrato.
Los eventos inválidos quedan en rejected y no pasan a detección.
Un archivo ilegible o JSON mal formado produce un error de ejecución.

## Integración temporal

Aegis.Demo referencia la librería Aegis.Contracts mediante ProjectReference.
Serializacion.cs serializa, deserializa y valida el EventRecord compartido.
La aplicación ejecutable es Aegis.Demo; Aegis.Contracts es una librería.

## Alcance

Esta es una demo completa del recorrido de datos, con informe HTML estático.
No incluye servidor, monitoreo real, base de datos ni interfaz interactiva.
No ejecuta acciones sobre el equipo. El lector anterior load_json_fixture
permanece disponible; la demo añade una entrada estricta que valida antes de detectar.

## Trabajo C# siguiente

Añadir una prueba que lea fixtures/events/process_started.json con
Serializacion.Deserialize y compruebe sus valores. Esto ampliará las pruebas
de ida y vuelta JSON existentes con un archivo compartido con Python.
Después ejecutar dotnet test Aegis.sln.
