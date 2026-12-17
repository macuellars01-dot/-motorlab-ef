# Vista previa independiente en UGREEN

No ejecutar dentro del proyecto Docker de producción.

1. Crear una carpeta nueva ludomundo-alpha con compose.yaml y una subcarpeta site.
2. Descomprimir el artefacto LUDOMUNDO-2-Alpha dentro de site (index.html debe estar directamente dentro).
3. Comprobar que el puerto 8093 está libre. Ejecutar docker compose -p ludomundo-alpha up -d desde la carpeta nueva.
4. En el NAS, comprobar curl -I http://127.0.0.1:8093/.
5. Configurar un proxy HTTPS independiente mediante Tailscale, en un puerto libre distinto de los servicios existentes. Consultar primero tailscale serve status; no resetear la configuración existente.
6. No introducir credenciales de producción ni activar sincronización Studio hasta validar el backend Beta.

El servidor está ligado únicamente a loopback y monta archivos en modo lectura. No incluye base de datos ni acceso a volúmenes de producción. Para detenerlo: docker compose -p ludomundo-alpha down.

No se ha ejecutado esta configuración en el NAS. El puerto es provisional.
