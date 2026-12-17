# LUDOMUNDO 2.0 · Auditoría de aceptación y entrega

Revisión de los 18 puntos de SPEC.md a 14 de diciembre de 2026. Evidencias verificadas sobre el commit 7635edb98a05454ad2f39bb65fc4a03ae24d58ea. El nuevo paquete se genera solo después de superar la integración, el navegador y la instalación sintética, y repetir Python y JS. Un resultado verde no certifica el NAS ni los datos originales. Esta entrega es candidata para revisión e instalación aislada, no autorización de despliegue.

- **Ensayado**: funcionalidad comprobada en el entorno de pruebas, no en producción.
- **Parcial**: existe una implementación o alternativa, pero hay un alcance no demostrado o no implementado.
- **Pendiente real**: depende de originales, cuentas, hardware o permisos no disponibles.

| Nº | Estado | Implementación y evidencia | Falta para aceptar el requisito completo |
|---|---|---|---|
| 1 | Parcial | Docker, PostgreSQL, acceso HTTPS privado previsto, persistencia independiente de Mac. Sin calificaciones. | Comprobar el DXP2800, Tailscale y acceso de los dispositivos reales con Mac apagado. |
| 2 | Parcial | Integración de código Alpha, Beta, MotorLab y RC45; 2724 ID únicos incluidos. | El recuento histórico de 2876 no coincide con los originales disponibles. Cotejar games.json y migration-snapshot.json privados, revisar 40 ID históricos de revisión no incluidos. |
| 3 | Parcial | Migración conjunta, respaldo y restauración probados; no sobrescribe variantes; reintento sin duplicados. | Resolver diferencias, bajas y datos solo locales; comparar medios reales y ajustes. No retirar originales. |
| 4 | Ensayado | Inicio, biblioteca, sesiones, unidades, IA, Studio y configuración, PWA sin conexión; 390/820/1440 px, Chromium/WebKit. | Safari/iOS físicos, instalación PWA, accesibilidad y rendimiento en el entorno final. |
| 5 | Ensayado | 2724 fichas empaquetadas, filtros por los campos del contrato, edición, favoritos, referencias a recursos, detección de duplicados. | Confirmar paridad y recursos privados del catálogo original. |
| 6 | Parcial | Reserva PostgreSQL atómica, cuota diaria Gemini, 5 EUR mensuales, cambios de mes y timeout simulados; pago desactivado. | Verificar proyecto gratuito, precios vigentes, límite externo y autorización independiente. No habilitar GPT. |
| 7 | Parcial | Chat flotante, contexto limitado, selección contra catálogo sincronizado, revisión de propuestas de fichas, sesiones y escenas. | Verificar calidad con proveedor real y conversación multivuelta; la búsqueda de vídeo es un flujo separado, no se acredita un agente de vídeo integral. |
| 8 | Ensayado | Fichas revisables, procedencia, similitud, aprobación renovada tras editar, nuevos ID locales. | Comprobar fuentes y adecuación real de las fichas creadas. |
| 9 | Parcial | Local e IA, inventario ampliado, restricciones y fases, bloqueo, sustitución y edición; pruebas con catálogo y respuestas simuladas. | La viabilidad y seguridad siguen siendo estimaciones. El local no demuestra solución global para toda combinación. La edad es orientativa. |
| 10 | Parcial | Unidades editables, orden, progresión, restricciones y sesiones de 45 minutos. | Unidad local de 12 sesiones probada con calma repetible y sin materiales obligatorios. El ensayo estricto de 12 sesiones, aros y pelotas obligatorios y sin repetir se detiene en sesión 3. No se inventan actividades. El guiado IA admite hasta 8 sesiones y 48 actividades por petición. No se acredita un mapeo curricular LOMLOE completo. |
| 11 | Ensayado | Editor manual, grupos, pases vinculados, turnos, relevos, trayectorias, recuperación desde otro cliente y exportaciones SVG estática/animada. | Comprobar táctil físico y reproducción de SVG exportado en dispositivos finales. No es MP4. |
| 12 | Parcial | Búsqueda autorizada en Wikimedia, asociación, sustitución y retirada, reproducción de medios privados sintéticos. | Comprobar resultados y disponibilidad de vídeos reales; no se garantiza que exista un vídeo para cada juego. |
| 13 | Parcial | PostgreSQL, autenticación, revisiones, conflictos, bajas de sesiones/unidades/escenas, recuperación y copias. Pruebas de referencias multimedia y reproducción. | Confirmar sincronización real. Medios existentes montados en solo lectura: no hay acreditación de subida directa de binarios nuevos al NAS. Los enlaces no son los archivos. |
| 14 | Parcial | MCP local stdio/HTTP y lectura remota privada probados; intercambio manual de texto con Plus sin API. | No se ha conectado ChatGPT Plus a este NAS ni demostrado escritura MCP. No prometer memoria compartida. |
| 15 | Ensayado | Frontend y backend reutilizados, Compose persistente y secreto del servidor. Se añaden topes de RAM/CPU/PID en la entrega candidata. | Medir en NAS real con cargas y servicios previos. Los límites de Compose requieren comprobar la nueva CI. |
| 16 | Parcial | 111 pruebas Python, 7 Node, tres flujos verdes del commit auditado. Integración, migración, restauración, seguridad, simulaciones de errores y cuotas. | Nueva CI de entrega, pruebas reales privadas, dispositivos físicos y rendimiento. |
| 17 | Ensayado | Cambios sucesivos registrados en STATUS.md, rama separada, sin aprobaciones rutinarias. | Mantener el estado y no confundir trabajo entre mensajes con ejecución automática. |
| 18 | Parcial | PR 16 en borrador, manuales y scripts de instalación/rollback. El workflow de entrega generará ZIP y SHA-256 si supera todas sus puertas. | Confirmar artefacto del commit nuevo, revisar diferencias privadas, aceptar instalación aislada y autorizar cambio final. |

## Evidencia exacta del commit auditado

- [Studio checks](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986617): 111 Python, 7 Node, sintaxis JS.
- [Studio path regression](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986645): correcto.
- [Studio browser checks](https://github.com/macuellars01-dot/-motorlab-ef/actions/runs/49244986620): browser, nas e install correctos. Chromium y WebKit, restauración, instalación del ZIP, datos sintéticos, originales de prueba intactos, segundo arranque bloqueado. La prueba de aprobación incompleta y posterior corrección pasó.
- [PR de revisión](https://github.com/macuellars01-dot/-motorlab-ef/pull/16): rama ludomundo-2-final, no fusionar automáticamente.

## Qué descargar

En Actions, abre la ejecución satisfactoria de Studio browser checks del commit de entrega. En Artifacts descarga LUDOMUNDO-2-candidato-<SHA>. Contiene el ZIP de instalación y su SHA-256, sin datos ni claves privadas. Los artefactos caducan a los 30 días. Descomprime primero el contenedor de GitHub y conserva juntos los dos archivos. No uses un artefacto de otro commit. Si no está publicado o alguna prueba falla, no se considera entregable validado. Comprueba también Studio path regression y Studio checks del mismo commit.

## Puerta final: una revisión privada, no reinstalaciones sucesivas

1. Descargar el paquete candidato validado y abrir Comparar-RC45.html sin conexión. Comparar los dos JSON originales. No subirlos a GitHub.
2. Con autorización, ejecutar INICIO.md una sola vez en el destino independiente. Verificar los tres respaldos, las referencias de medios y pendientesRevision. Si hay diferencias, mantener los originales, no instalar otra copia ni forzar una variante.
3. Probar acceso privado en Mac, iPad/iPhone con Mac apagado; crear y editar una ficha de prueba, una sesión, una unidad y una escena, confirmar desde otro cliente; probar imagen y vídeo reales.
4. Si se desea usar Gemini, comprobar proyecto sin facturación y modelo compatible. GPT continúa desactivado. Validar resultados, no solo el código.
5. Solo tras resolver discrepancias y recibir autorización expresa, decidir el cambio de acceso definitivo. La vuelta atrás conserva los contenedores originales.

No se ha efectuado conexión al NAS ni gasto en IA. No se declara cumplido el contrato integral.
