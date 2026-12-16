# AEGIS Mobile

## Android 1.2.0 · Vista previa ARM64

[Versiones y archivos de verificación](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/releases) · [Compilación](https://github.com/muirsuelen27-pixel/AEGIS-Downloads/actions/workflows/android.yml)

La aplicación **AEGIS Preview** se instala por separado con el identificador `dev.mathias.aegis.mobile.preview`. La firma de prueba se genera para cada compilación. Una actualización con otra firma requiere desinstalar la vista previa y puede borrar sus datos. Conservá cualquier información necesaria antes de hacerlo.

### Elegí cómo entrar

- **Iniciar sesión en Cloud** abre el navegador del dispositivo. Usá tu misma cuenta de [AEGIS Cloud](https://aegis-sentinel-api.mathias-arayamuir.workers.dev/). Para empezar desde cero elegí **Crear cuenta Cloud**. La cuenta guarda el último resumen importado, con totales y revisadas.
- **Conectar al servidor local** abre el ingreso nativo para el servicio Python. Necesitás su dirección HTTPS y una cuenta en esa instalación. La biometría permite volver a abrir una sesión local guardada.
- **Sin conexión** permite consultar el resumen cifrado del navegador si lo guardaste previamente en ese dispositivo. Las funciones remotas del servidor requieren conexión.

### Prueba de aceptación en Android

1. Compará el SHA-256 del APK con SHA256SUMS.txt y verificá que aparezca AEGIS Preview.
2. Abrí Cloud, creá una cuenta de prueba y cargá un archivo JSON con `{"total":4,"reviewed":1}`. Verificá tres pendientes. Una segunda cuenta nueva debería aparecer vacía.
3. Volvé a la app y probá un servidor autorizado. Verificá que una contraseña incorrecta no abra el panel y que una cuenta válida solo muestre los datos de su instalación.
4. Probá el acceso web guardado en modo avión. Registrá por separado modelo, versión de Android y resultado. Las pruebas de 1.0.3 corresponden a la versión anterior.

## Desarrollo

Aplicación Expo SDK 58 para iOS y Android. Usa el backend Python existente mediante HTTPS. En compilaciones con entrenamiento habilitado, la opción **Explorar demo privada** usa exclusivamente `src/demo.ts` y no requiere una cuenta, servidores ni red.

## Iniciar en Expo Go

Desde `mobile`, ejecuta `npm ci` y `.\start-dev.ps1`; abre el QR en Expo Go. El PC y el teléfono deben compartir red. Configura tu propio proyecto Expo para las compilaciones. En Windows no hay simulador iOS local. La demo ya se abrió en un iPhone con Expo Go y se recorrieron las cinco secciones en un emulador Android con Expo Go. La prueba en dispositivos físicos sigue pendiente.

En navegador, `npx expo start --web` permite recorrer la demo. La conexión real está limitada a iOS y Android.

## Conectar datos reales

El backend web normal escucha solo en el PC. Para probar móvil en red privada, inicia el backend con un certificado TLS que iOS y Android consideren confiable y que incluya la IP o nombre de red usados por el teléfono:

```powershell
.\start-mobile-https.ps1 -BindAddress 192.168.0.10 -TlsCert C:\ruta\certificado.pem -TlsKey C:\ruta\clave.pem
```

Sustituye las rutas e IP de ejemplo; introduce `https://192.168.0.10:8443` en la app. No se omite la validación del certificado. La API móvil está deshabilitada de forma predeterminada y se activa solo con este inicio. Mantén el servicio en una red privada y limita el firewall a dispositivos autorizados. Las contraseñas y claves SSH nunca se guardan en el teléfono; el token de sesión se guarda en el almacén seguro del dispositivo. La biometría desbloquea una sesión guardada y **no sustituye** la autenticación del backend.

## Funciones

| Función | Estado |
| --- | --- |
| Demo local, navegación, alertas, evidencia, eventos, servidores, informes y auditoría ficticia | Implementada; cinco secciones y detalle de alerta probados en la APK 1.0.3 de Android; abierta en Expo Go iPhone y probada en web |
| Login por contraseña, HTTPS, sesiones seguras y roles | Implementada; API probada automáticamente; pendiente prueba iPhone/Android con certificado confiable |
| Desbloqueo con Face ID o huella | Implementado; requiere compilación nativa y prueba física; Face ID no se prueba en Expo Go |
| Dashboard, alertas y revisión, filtros de eventos, servidores, informes PDF y cifrados | Implementados; exportación y flujos reales pendientes de prueba física |
| Importación JSON (máximo 2 MB y 5000 eventos) y gestión de cuentas administradoras | Implementadas; pendientes de prueba física con backend |
| Avisos locales por alertas nuevas | Implementados con permiso explícito; sincronización cada minuto mientras la app está abierta; falta prueba completa con backend real y alertas nuevas |
| Actualización de datos en Android | Botón «Actualizar datos» probado en el emulador; el gesto nativo de actualización ocultaba el contenido con este entorno y se mantiene solo en iOS |
| Notificaciones push con la app cerrada, recuperación de acceso y otros proveedores de identidad | Pendientes: el backend no dispone de esos servicios |
| Distribución comercial y licencias | Pendientes de pruebas físicas, firma iOS, cuentas de tiendas y revisión de seguridad |

El registro inicial y la recuperación de administradores se hacen desde la web local. La app no acepta creación remota de un administrador inicial. Se puede consultar y crear cuentas desde móvil si ya existe una sesión de administrador.

## Verificar y compilar

```powershell
npm run typecheck
npm run lint
npx expo-doctor
npx expo export --platform ios
npx expo export --platform android
node --experimental-strip-types --test src/services/validation.test.ts src/services/alertPolicy.test.ts
```

`eas.json` define `preview` para una APK Android interna, `simulator` para un paquete de simulador iOS y `production` para builds de tienda. Para solicitar una APK: `npx eas-cli@latest build --platform android --profile preview`. La instalación iOS en un iPhone fuera de Expo Go necesita firma y aprovisionamiento de Apple; también falta resolver el cuestionario de cifrado de App Store Connect. Un paquete JavaScript generado no equivale a una prueba nativa completa.

