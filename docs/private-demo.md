# Laboratorio privado de demostración

El arranque lee opcionalmente `work/demo-user.txt`, con un único nombre de cuenta
existente. También se puede indicar `--demo-user NOMBRE`. Solo esa cuenta recibe
el espacio de demostración; su inicio de sesión y permisos siguen siendo reales.

La cuenta seleccionada ve un aviso permanente. En Servidores:

1. `demo-ubuntu` → Probar conexión: éxito simulado, sin tráfico de red.
2. Consultar eventos: cuatro eventos ficticios, tres fallos de acceso y un éxito.
   El motor normal de AEGIS procesa los eventos y genera la alerta.
3. `demo-offline` → Probar conexión: error de tiempo de espera simulado.
4. Las alertas se pueden revisar y consultar posteriormente en Historial.

Es una simulación del flujo SSH, no un servidor SSH real ni una prueba de la VM.
Todas las fuentes agregadas dentro de este espacio se simulan. No introduzcas
claves o credenciales reales. No se ejecuta ningún comando remoto.

Los eventos, revisiones, servidores y auditoría se guardan en una base cifrada
separada por cuenta (`work/demo-<identificador>.sqlite3`). Los endpoints de otras
cuentas usan su espacio normal y no pueden consultar esos lotes ni exportarlos.
Las cuentas administrativas se gestionan en el espacio normal.

Para volver al espacio real, vacía `work/demo-user.txt` y reinicia AEGIS.
Los datos reales se conservan y los de demo quedan disponibles al reactivarla.
