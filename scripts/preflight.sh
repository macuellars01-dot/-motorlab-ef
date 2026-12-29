#!/bin/sh
# Read-only checks for a first installation on a Linux host.
set -eu
fail(){ printf '%s\n' "$1" >&2; exit 1; }
test -f compose.yaml && test -f .env && test ! -L .env || fail 'Abre la carpeta nueva y prepara un archivo .env privado.'
case "$(stat -c %a .env)" in 400|600) ;; *) fail 'Protege .env con chmod 600 .env.' ;; esac
for extra in compose.override.yaml compose.override.yml docker-compose.override.yml docker-compose.override.yaml compose.yml; do
  test ! -e "$extra" || fail 'Hay archivos Compose adicionales. Utiliza una carpeta nueva.'
done
if env | cut -d= -f1 | grep -Eq '^(COMPOSE_.*|DOCKER_HOST|DOCKER_CONTEXT|DB_PASSWORD|MOTORLAB_TOKEN|LUDOMUNDO_READ_TOKEN|LUDO_PORT|GEMINI_API_KEY|GEMINI_MODEL|GEMINI_UNBILLED_PROJECT|GEMINI_DAILY_REQUESTS|OPENAI_API_KEY|OPENAI_ENABLED|OPENAI_MODEL|ALLOW_GPT_FALLBACK)$'; then
  fail 'Hay variables externas de Docker o de la aplicación. Abre una terminal limpia.'
fi
# Never source .env. Only the generated settings are permitted at first start.
awk -F= '
  FNR==NR { defaults[$1]=$2; next }
  NF!=2 || !($1 in defaults) || seen[$1]++ {bad=1; next}
  $1=="DB_PASSWORD" || $1=="MOTORLAB_TOKEN" {
    if(length($2)!=64 || $2 !~ /^[0-9a-f]+$/)bad=1
    secret[$1]=$2; next
  }
  $1=="LUDO_PORT" {
    if($2 !~ /^[1-9][0-9]*$/ || $2+0<1024 || $2+0>65535)bad=1
    next
  }
  $1=="GEMINI_DAILY_REQUESTS" {if($2!="0")bad=1; next}
  $1=="GEMINI_FALLBACK_MODELS" {if($2!="" && $2!=defaults[$1])bad=1; next}
  $2!="" {bad=1}
  END {
    for(k in defaults)if(seen[k]!=1)bad=1
    if(!seen["DB_PASSWORD"] || !seen["MOTORLAB_TOKEN"] || !seen["LUDO_PORT"])bad=1
    if(secret["DB_PASSWORD"]==secret["MOTORLAB_TOKEN"])bad=1
    exit bad
  }
' .env.example .env || fail 'Configuración inicial no válida. Usa claves distintas y deja la IA desactivada.'
port=$(sed -n 's/^LUDO_PORT=//p' .env)
docker compose config -q >/dev/null 2>&1 || fail 'No se pudo validar Compose.'
endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
case "$endpoint" in unix://*) ;; *) fail 'Ejecuta la comprobación en el equipo de destino con Docker local.' ;; esac
project=ludomundo-final
containers=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
test -z "$containers" || fail 'Ya existen contenedores del proyecto, incluso detenidos. No se iniciará otra instalación.'
volumes=$(docker volume ls -q)
if printf '%s\n' "$volumes" | grep -Fxq "${project}_datos"; then
  fail 'El volumen de datos ya existe. Conserva el volumen y revisa las copias.'
fi
networks=$(docker network ls --format '{{.Name}}')
if printf '%s\n' "$networks" | grep -Fxq "${project}_default"; then
  fail 'La red del proyecto ya existe. Revisa la instalación anterior.'
fi
published=$(docker ps -q --filter "publish=$port")
test -z "$published" || fail 'Docker ya utiliza ese puerto.'
test -r /proc/net/tcp || fail 'Ejecuta la comprobación en el servidor Linux de destino.'
set -- /proc/net/tcp
if test -r /proc/net/tcp6; then set -- "$@" /proc/net/tcp6; fi
awk -v port="$(printf '%04X' "$port")" '$4=="0A" && $2 ~ ":" port "$" {busy=1} END{exit busy}' "$@" ||
  fail 'El puerto local está ocupado. Elige otro LUDO_PORT.'
printf 'Comprobación inicial correcta. Puerto local %s. No se ha iniciado ningún servicio.\n' "$port"
