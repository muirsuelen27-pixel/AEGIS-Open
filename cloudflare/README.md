# AEGIS en Cloudflare Pages

Demo independiente. En Pages conectar AEGIS-Open, rama main, raíz cloudflare, sin framework, comando exit 0 y salida public. Usar un proyecto separado para conservar el sitio oficial. No requiere secretos, Workers ni base de datos.

Desde cloudflare ejecutar `python -m http.server 8080 --bind 127.0.0.1 --directory public` y abrir http://127.0.0.1:8080/.

Las rutas GET /api/state.json, /api/servers.json, /api/alerts.json y /api/health.json son instantáneas estáticas de ejemplo. La última solo comprueba que se sirve el archivo. Las alertas contienen servidor, prioridad y mensaje en ese orden. Nunca copiar registros reales a public.

Para verificar, filtrar web-01 y confirmar dos filas. Marcar una y comprobar tres pendientes globales y una revisada. Cambiar el filtro y volver conserva la selección. Recargar restaura las cuatro pendientes. Comprobar también en móvil y con movimiento reducido.
