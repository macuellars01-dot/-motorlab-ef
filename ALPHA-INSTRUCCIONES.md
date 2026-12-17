# LUDOMUNDO 2.0 Alpha

Versión experimental independiente. No sustituir la instalación original.

## Probar en Mac o PC

1. Descargar y descomprimir el paquete LUDOMUNDO-2-Alpha.
2. Abrir una terminal en la carpeta que contiene index.html.
3. Ejecutar `python3 -m http.server 8765 --bind 127.0.0.1`.
4. Abrir http://127.0.0.1:8765/ en el navegador.
5. Para cerrar el servidor, pulsar Control+C.

No abrir index.html directamente: el catálogo necesita HTTP.
Usar un puerto/origen distinto del de producción. No configurar credenciales de producción.
La sincronización general está desactivada. No conectar LUDO IA ni sincronizar Studio hasta validar el servidor Beta independiente.
Los cambios locales se conservan en el navegador; no constituyen una copia de seguridad.
Las propuestas pedagógicas necesitan revisión docente.

## Comprobaciones iniciales

- Inicio, catálogo y búsqueda.
- Constructor de sesiones y unidades.
- Generador local sin Gemini.
- Studio: objetos, trayectorias, reproducción, guardado y recuperación.
- Revisar diseño en Safari y pantallas pequeñas.

La distribución contiene el frontend, no instala ni modifica el backend del NAS.
