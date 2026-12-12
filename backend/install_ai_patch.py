"""Offline patch for the original LUDOMUNDO server.py. Run only on a staging copy first."""
import argparse
import ast
from pathlib import Path
import shutil

ROUTE = '''        if self.path == "/ai/chat":
            try:
                from ludo_ai import chat
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 4000000:
                    self.send_json(413, {"error": "Solicitud demasiado grande o vacía"})
                    return
                payload = json.loads(self.rfile.read(length))
                if not isinstance(payload, dict):
                    raise ValueError("Solicitud no válida")
                self.send_json(200, chat(payload))
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
            except Exception:
                self.send_json(502, {"error": "No se pudo completar la consulta IA"})
            return

'''
def patch(path):
    original = path.read_text(encoding="utf-8")
    if 'if self.path == "/ai/chat":' in original:
        raise SystemExit("La ruta ya existe; no se modifica nada.")
    anchor = '        if self.path != "/sync":'
    if original.count(anchor) != 1:
        raise SystemExit("Versión de servidor no reconocida.")
    tree = ast.parse(original)
    post = next((n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef) and n.name == "do_POST"), None)
    if post is None:
        raise SystemExit("No se encontró do_POST.")
    segment = ast.get_source_segment(original, post)
    if not segment or anchor.strip() not in segment or segment.index("if not self.authorized():") > segment.index(anchor.strip()):
        raise SystemExit("No se confirmó autenticación previa.")
    patched = original.replace(anchor, ROUTE + anchor, 1)
    compile(patched, str(path), "exec")
    backup = path.with_suffix(".py.pre-ludo-ia")
    if backup.exists():
        raise SystemExit("Ya existe copia de seguridad; no se modifica nada.")
    shutil.copy2(path, backup)
    temp = path.with_suffix(".py.tmp")
    temp.write_text(patched, encoding="utf-8")
    shutil.copymode(path,temp)
    temp.replace(path)
    print("Ruta añadida; copia:", backup)
if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("server", type=Path)
    args = parser.parse_args()
    patch(args.server)
