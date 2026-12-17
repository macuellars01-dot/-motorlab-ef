# Prueba visual Beta

1. En el NAS, comprobar `sudo docker port ludomundo-ia-beta-api-beta-1 8090/tcp`. Debe mostrar 127.0.0.1:8092.
2. Desde el Mac, abrir un túnel con `ssh -N -L 127.0.0.1:8092:127.0.0.1:8092 USUARIO@NAS` usando la dirección SSH habitual. Mantener abierto.
3. Descargar beta-session.html de esta rama. Servirlo desde una carpeta independiente con `python3 -m http.server 8765 --bind 127.0.0.1` y abrir http://127.0.0.1:8765/beta-session.html.
4. Introducir exclusivamente el token Beta. Generar 3 juegos para quinto, 45 minutos, fases 10/30/5, aros y pelotas obligatorios.
5. Comprobar validación, IDs, tiempos, adecuación pedagógica y exportación JSON. No importar en producción durante la prueba.

No publicar esta página en GitHub Pages para esta prueba: se sirve localmente para evitar problemas de contexto HTTPS/HTTP y acceso a loopback. No guardar tokens en archivos ni compartirlos. No modificar la configuración de producción.
