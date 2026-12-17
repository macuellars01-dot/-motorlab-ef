"""Read-only MCP over stdio for a selected export or the authenticated catalog service."""
import json
import os
from pathlib import Path
from mcp.server.fastmcp import FastMCP
from catalog_bridge import search_catalog, public_card, visible, validate_mcp

mcp = FastMCP("LUDOMUNDO", log_level="WARNING")

def load_catalog():
    try:
        path = Path(os.environ["LUDOMUNDO_CATALOG_PATH"])
        if not path.is_file() or path.stat().st_size > 64*1024*1024:
            raise ValueError
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            data = data.get("games")
        if not isinstance(data, list) or not 1 <= len(data) <= 5000:
            raise ValueError
        records = []
        seen = set()
        for row in data:
            if not isinstance(row, dict):
                raise ValueError
            game = row.get("data", row)
            if not isinstance(game, dict):
                raise ValueError
            identifier = row.get("id", game.get("id"))
            if (type(identifier) not in (str,int) or not str(identifier).strip()
                    or str(identifier) in seen or str(game.get("id",identifier)) != str(identifier)
                    or not isinstance(game.get("title"), str) or not game["title"].strip()):
                raise ValueError
            seen.add(str(identifier))
            records.append(dict(public_card(game),id=identifier))
        return [r for r in records if visible(r)]
    except (OSError, KeyError, ValueError, RecursionError):
        raise ValueError("Revisa el archivo de catálogo y sus identificadores.") from None


def live(operation, **fields):
    from http.client import HTTPConnection, HTTPSConnection
    from urllib.parse import urlsplit
    try:
        base=urlsplit(os.environ["LUDOMUNDO_READ_URL"])
        secret=os.environ["LUDOMUNDO_READ_TOKEN"]
        if (not base.hostname or base.username is not None or base.path not in ("","/")
                or base.fragment or base.query or len(secret)<32):
            raise ValueError
        if base.scheme=="https":
            transport=HTTPSConnection
        elif base.scheme=="http" and base.hostname in ("localhost","127.0.0.1","::1"):
            transport=HTTPConnection
        else:
            raise ValueError
        conn=transport(base.hostname,base.port,timeout=15)
        try:
            conn.request("POST","/api/catalog/read",json.dumps(dict(operation=operation,**fields)),
                         {"Content-Type":"application/json","X-Ludo-Read":secret})
            response=conn.getresponse()
            if response.status!=200:
                raise ValueError
            return json.loads(response.read())
        finally:
            conn.close()
    except Exception:
        raise ValueError("Consulta sin confirmar. Revisa la conexión, el permiso de lectura y la solicitud.") from None


@mcp.tool()
def buscar_juegos(consulta: str = "", edad: str = "", material: str = "", espacio: str = "", intensidad: str = "", tipo: str = "", fuente: str = "", limite: int = 20, query: str = "", curso: str = "", descripcion: str = "", objetivos: str = "", agrupamiento: str = "") -> list[dict]:
    """Busca juegos existentes y devuelve sus identificadores originales. No modifica datos."""
    if consulta and query and consulta!=query:
        raise ValueError("Consultas distintas")
    consulta=consulta or query
    filters = {k:v for k,v in {"age":edad,"material":material,"space":espacio,"intensity":intensidad,"type":tipo,"source":fuente,"course":curso,"description":descripcion,"objectives":objetivos,"groupings":agrupamiento}.items() if v}
    if os.getenv("LUDOMUNDO_READ_URL"):
        return live("search",query=consulta,filters=filters,limit=limite)
    return search_catalog(load_catalog(), consulta, filters, limite)

@mcp.tool()
def consultar_juego(identificador: str = "", id: str = "") -> dict:
    """Consulta un juego existente por su identificador exacto, sin modificarlo."""
    if identificador and id and identificador!=id:
        raise ValueError("Identificadores distintos")
    identificador=identificador or id
    if os.getenv("LUDOMUNDO_READ_URL"):
        return live("get",id=identificador)
    for game in load_catalog():
        if str(game.get("id")) == identificador:
            return game
    return {"error": "Juego no encontrado"}

@mcp.tool()
def validar_planificacion(propuesta: dict) -> dict:
    """Valida sesiones y unidades para importación manual. No guarda datos."""
    if os.getenv("LUDOMUNDO_READ_URL"):
        return live("validate",proposal=propuesta)
    return validate_mcp(propuesta, load_catalog())

if __name__ == "__main__":
    transport=os.getenv("LUDOMUNDO_MCP_TRANSPORT","stdio")
    if transport=="stdio":
        mcp.run(transport="stdio")
    elif transport=="streamable-http":
        import uvicorn
        from http_guard import BearerGate, load_token
        token=load_token(os.environ["LUDOMUNDO_MCP_TOKEN_FILE"])
        if any(token.decode()==os.getenv(k) for k in ("MOTORLAB_TOKEN","LUDOMUNDO_READ_TOKEN")):
            raise ValueError("El acceso MCP requiere una clave independiente.")
        uvicorn.run(BearerGate(mcp.streamable_http_app(),token),host="127.0.0.1",
                    port=8000,access_log=False,log_level="warning")
    else:
        raise ValueError("Transporte no permitido")
