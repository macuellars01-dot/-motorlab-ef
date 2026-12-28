# Instalación y actualización de LUDOMUNDO 2.0 (versión integral candidata)

Este documento describe el procedimiento seguro para instalar o actualizar
LUDOMUNDO 2.0 en el NAS a partir del paquete de integración, con respaldo
previo, verificación y reversión. **La instalación definitiva en producción
requiere la autorización final del docente** (ver `AGENTS.md`); hasta
entonces, toda verificación se realiza en la instancia experimental.

## 1 · Paquete candidato

- Generación: `sh scripts/package.sh <carpeta-privada>` produce
  `ludomundo-integracion-<commit>.zip` (+ `.sha256`) con solo los archivos
  versionados necesarios, verificado con `catalog-review.py` y `unzip -tq`.
- Verificación del paquete: comprueba el SHA-256 antes de usarlo:
  `sha256sum -c ludomundo-integracion-*.sha256`.
- Cada paquete se identifica por el commit de Git; la etiqueta
  `ludostudio-v1` marca el punto de recuperación del motor 3D.

## 2 · Respaldo previo (obligatorio)

En el NAS, antes de cualquier actualización:

```sh
cd /volume1/docker/<instancia>
TS=$(date +%Y%m%d-%H%M%S)
mkdir -p respaldos/codigo-$TS
cp -a ludomundo/. respaldos/codigo-$TS/          # aplicación
docker exec <contenedor-db> pg_dump -U postgres ludo > respaldos/db-$TS.sql  # datos
echo "BACKUP=respaldos/codigo-$TS db=respaldos/db-$TS.sql" > respaldos/ultimo-despliegue.txt
```

Los respaldos jamás se sobrescriben: cada despliegue crea su carpeta
`respaldos/codigo-<fecha>` y su volcado `db-<fecha>.sql`. El archivo
`ultimo-despliegue.txt` registra el respaldo vigente.

## 3 · Actualización (instancia experimental)

```sh
cd /volume1/docker/<instancia>/paquetes
unzip -o ludomundo-integracion-<commit>.zip -d extraido-<commit>
cp -a extraido-<commit>/ludomundo/. ../ludomundo/   # sin tocar .env ni data/
cd ..
export DOCKER_CONFIG=<config>
docker compose -p <proyecto> build app && docker compose -p <proyecto> up -d
```

- **Nunca** se copian `.env` (secretos) ni `data/` (catálogo local): el
  paquete no los contiene y `cp` los conserva.
- Verificación tras actualizar: `curl -fsS http://127.0.0.1:<puerto>/api/health`
  (código 200) y una comprobación de la aplicación en el navegador.

## 4 · Recuperación (rollback)

Si la verificación falla o el docente decide revertir:

```sh
cd /volume1/docker/<instancia>
docker compose -p <proyecto> stop app
cp -a respaldos/codigo-<TS-de-ultimo-despliegue.txt>/. ludomundo/
# Solo si hubo cambios de datos incompatibles:
docker exec -i <contenedor-db> psql -U postgres -d ludo < respaldos/db-<TS>.sql
docker compose -p <proyecto> build app && docker compose -p <proyecto> up -d
```

La primera ejecución de la app tras revertir sincroniza desde los
respaldos locales del navegador y del NAS; el protocolo de sincronización
(versiones + tombstones + papelera) conserva historial y permite recuperar
sesiones, unidades, juegos y representaciones eliminadas por error.

## 5 · Instalación desde cero

1. Copiar el paquete y descomprimirlo en `/volume1/docker/<instancia>/`.
2. Crear `.env` a partir de `.env.example` (token, dominio Tailscale,
   puertos; sin secretos en el repositorio).
3. `docker compose up -d` (crea PostgreSQL y la app; el esquema se inicializa
   automáticamente).
4. Sincronizar: abrir la aplicación, configurar el acceso al NAS y pulsar
   «Sincronizar». Los datos del navegador (sesiones, unidades, juegos,
   representaciones) se suben al NAS.

## 6 · Estado de la versión candidata

- Fases 1–7 del motor LUDO Studio: verificadas (etiqueta `ludostudio-v1`).
- Flujos completos: auditoría integral 26/26 en la instancia experimental
  (biblioteca con búsqueda sin tildes y favoritos, creación/edición/
  eliminación de juegos con papelera, LUDO Vídeo IA, LUDO IA, Studio,
  exportación, sincronización y compatibilidad Safari/iPhone/iPad).
- Regresión: backend 165/165 y todas las suites de navegador re-ejecutadas.
- Limitaciones conocidas: ver «Limitaciones» al final de PROGRESS.md.
