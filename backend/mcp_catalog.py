"""Read-only MCP over stdio for an explicitly selected catalog export."""
import json
import os
from pathlib import Path
from mcp.server.fastmcp import FastMCP
from catalog_bridge import search_catalog

mcp = FastMCP("LUDOMUNDO")

FIELDS = frozenset(("id", "title", "description", "age", "course", "material", "space",
                    "intensity", "type", "objectives", "groupings", "organization", "development",
                    "rules", "variants", "adaptations", "safety", "needsReview", "source",
                    "kind", "visibility"))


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
            record = {k:v for k,v in game.items() if k in FIELDS and
                      (type(v) in (str,bool,int,float) or
                       isinstance(v,list) and all(isinstance(item,str) for item in v))}
            records.append(dict(record,id=identifier))
        return records
    except (OSError, KeyError, ValueError, RecursionError):
        raise ValueError("Revisa el archivo de catálogo y sus identificadores.") from None


@mcp.tool()
def buscar_juegos(consulta: str = "", edad: str = "", material: str = "", espacio: str = "", intensidad: str = "", tipo: str = "", fuente: str = "", limite: int = 20) -> list[dict]:
    """Busca juegos existentes y devuelve sus identificadores originales. No modifica datos."""
    filters = {k:v for k,v in {"age":edad,"material":material,"space":espacio,"intensity":intensidad,"type":tipo,"source":fuente}.items() if v}
    return search_catalog(load_catalog(), consulta, filters, limite)

@mcp.tool()
def consultar_juego(identificador: str) -> dict:
    """Consulta un juego existente por su identificador exacto, sin modificarlo."""
    for game in load_catalog():
        if str(game.get("id")) == identificador:
            return game
    return {"error": "Juego no encontrado"}

@mcp.tool()
def validar_planificacion(propuesta: dict) -> dict:
    """Valida sesiones y unidades para importación manual. No guarda datos."""
    from proposal_validation import validate_proposal
    return validate_proposal(propuesta, load_catalog())

if __name__ == "__main__":
    mcp.run(transport="stdio")
