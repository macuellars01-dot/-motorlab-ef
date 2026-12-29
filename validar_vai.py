"""Validación del análisis mejorado de LUDO Vídeo IA con juegos archivados.

Control de cuota (fase 39):
- Máximo DOS intentos por vídeo (GEMINI_MAX_ATTEMPTS=2) para no agotar la
  cuota diaria ante tormentas de 503.
- La validación SE SUSPENDE tras dos errores de disponibilidad consecutivos
  (se conservan y reutilizan los análisis ya conseguidos).
- Los análisis satisfactorios se guardan y se reutilizan en ejecuciones
  posteriores sin consumir cuota (merge con el JSON previo).
- Sin confirmar fichas (analyze devuelve propuestas; commit es aparte).

Ejecutar cuando haya cuota:
  docker compose -p ludomundo-video-prueba cp ludomundo/validar_vai.py app:/tmp/validar_vai.py
  docker compose -p ludomundo-video-prueba exec -T app python /tmp/validar_vai.py
  docker compose -p ludomundo-video-prueba cp app:/tmp/validacion_vai.json validacion_vai.json
"""
import base64, glob, json, os, sys
os.environ["GEMINI_MAX_ATTEMPTS"] = "2"  # antes de importar providers
sys.path.insert(0, '/app')
import video_ai
from pedagogical import evaluar

SECRET = os.environ["MOTORLAB_TOKEN"].encode()
VIDEOS = {
  '82d0379e6ce6': 'Conducción de pelota y slalom con bastón',
  'aae70fa3cc09': 'Pac-Man Humano en Laberinto',
  'ac4dda603628': 'Puentes congelados',
  'c0c921569103': 'Relevos de persecución por equipos',
  'c64a012eb24f': 'Boto en el chino y recojo',
}
OUT = '/tmp/validacion_vai.json'
AVAILABILITY_ERRORS = ("no está disponible", "HTTP 503", "agotada")

# Reutilizar análisis previos sin consumir cuota.
out = {}
if os.path.exists(OUT):
    try:
        out = json.load(open(OUT))
    except (ValueError, OSError):
        out = {}
reused = [k for k, v in out.items() if v.get('titulo_nuevo')]
if reused:
    print('reutilizados sin cuota:', ', '.join(reused), file=sys.stderr)

consecutive_errors = 0
for sha, titulo in VIDEOS.items():
    if out.get(sha, {}).get('titulo_nuevo'):
        continue  # ya analizado con éxito: no gastar
    if consecutive_errors >= 2:
        out.setdefault(sha, {})['error'] = ('validación suspendida: errores de '
            'disponibilidad persistentes; reintentar en el próximo restablecimiento')
        print(sha, '→ suspendida', file=sys.stderr)
        continue
    hits = glob.glob(f'/srv/media/videos/ludo-importados/{sha}*.mp4')
    if not hits:
        out[sha] = {'error': 'archivo no encontrado'}
        continue
    data = open(hits[0], 'rb').read()
    payload = {
        'kind': 'file', 'authorized': True, 'consent': True,
        'attribution': 'Re-análisis de validación del archivo archivado (copia autorizada).',
        'file': base64.b64encode(data).decode(),
        'students': 24,
    }
    try:
        result = video_ai.analyze(payload, SECRET, [])
        # Evaluación objetiva contra la referencia pedagógica verificada
        # (fixtures externos; jamás dentro del prompt).
        texto_analisis = ' '.join(str(result.get('game', {}).get(k) or '')
                                  for k in ('description', 'rules', 'development'))
        evaluacion = evaluar(texto_analisis, sha) if sha in (
            '82d0379e6ce6', 'aae70fa3cc09') else None
        out[sha] = {
            'titulo_original': titulo,
            'titulo_nuevo': result.get('game', {}).get('title'),
            'reply': result.get('reply'),
            'warning': result.get('warning'),
            'description': result.get('game', {}).get('description'),
            'rules': result.get('game', {}).get('rules'),
            'development': result.get('game', {}).get('development'),
            'plan': result.get('plan'),
            'pedagogical': result.get('pedagogical'),
            'aclaraciones': result.get('aclaraciones'),
            **({'evaluacion': evaluacion} if evaluacion else {}),
        }
        consecutive_errors = 0
        nota = f" · evaluación {evaluacion['puntuacion']}/100" if evaluacion else ''
        print(sha, '→ OK:', str(result.get('game', {}).get('title'))[:50], nota, file=sys.stderr)
    except Exception as e:
        msg = str(e)
        out[sha] = {'error': msg[:300]}
        if any(k in msg for k in AVAILABILITY_ERRORS):
            consecutive_errors += 1
        else:
            consecutive_errors = 0
        print(sha, '→ ERROR:', msg[:120], file=sys.stderr)
    # Guardar tras cada vídeo: los éxitos se conservan aunque se suspenda.
    with open(OUT, 'w') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

with open(OUT, 'w') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
ok = sum(1 for v in out.values() if v.get('titulo_nuevo'))
print(f'validación: {ok}/{len(VIDEOS)} analizadas · {OUT}', file=sys.stderr)
