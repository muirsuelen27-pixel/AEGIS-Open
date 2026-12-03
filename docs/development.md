# Reparto de desarrollo

## Escenarios C#

Rama sugerida: feature/csharp-demo-scenarios.

`DemoScenarioGenerator.Generate(string scenario, string host,
DateTimeOffset start)` devuelve una lista de `EventRecord`.

- normal: accesos correctos.
- failed-logins: tres login_failed dentro de cinco minutos.
- outside-window: tres login_failed separados por más de cinco minutos.

Usar schema_version 1, category authentication, source demo-csharp,
payload.action login_success o login_failed e IDs únicos.
Exportar una lista JSON por escenario con la serialización existente.
Probar cantidades, acciones, fechas e IDs. Ejecutar dotnet test Aegis.sln.
Solo failed-logins debe generar la alerta al importar en Python.

Exporta un escenario desde la raíz del repositorio con:

```powershell
dotnet run --project dotnet\Aegis.Demo -- failed-logins.json failed-logins lab-host 2026-11-09T12:00:00Z
```

Los escenarios disponibles son `normal`, `failed-logins` y `outside-window`.
La hora de inicio es opcional; si se omite, se usa la hora UTC actual.
La validación de C# y Python exige ahora `schema_version` exactamente igual a 1.
Los IDs son reproducibles para los mismos parámetros y todas las fechas se
normalizan a UTC, lo que permite comparar ejecuciones y resultados de pruebas.

## Codex: API y experiencia local

Mantiene src/aegis/web.py, almacenamiento, simulación SSH y frontend.
Evitar editar el mismo archivo al mismo tiempo; avisar antes de cambiar de área.
No restaurar archivos antiguos desde Git sin revisar los cambios locales.

## Mapa del proyecto

- src/aegis: motor, API, almacenamiento, cifrado y TLS.
- src/aegis/agents: recolectores reales y simulación explícita.
- frontend: React y estilos.
- dotnet: contrato, serialización y productores C#.
- tests y fixtures: pruebas y ejemplos.
- docs: guías de HTTPS, demo privada y laboratorio Linux.
- work: datos privados, certificados y archivos temporales; excluido de Git.

## Comprobación manual de la interfaz

Iniciar con start-app.ps1, entrar con root y comprobar:

1. Servidores: buscar, actualizar lista, editar, cancelar y guardar.
2. Probar demo-ubuntu: muestra resultado y hora en su tarjeta.
3. Probar demo-offline: muestra el error simulado.
4. Consultar eventos: cambia a Actividad con cuatro eventos.
5. Abrir/cerrar detalle, buscar y filtrar.
6. Alertas: marcar revisada y reabrir.
7. Elegir un lote del historial y descargar su informe cifrado.
8. Archivar un servidor, activar Ver archivados y restaurarlo.
9. Cerrar sesión y comprobar que no quedan datos de la cuenta anterior.

El archivo conserva los informes; la consulta SSH queda bloqueada mientras el
servidor está archivado. La prueba automatizada cubre estos cambios en la API.
La revisión visual completa quedó pendiente por una limitación del control del navegador.
