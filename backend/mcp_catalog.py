"""Local MCP prototype. No NAS access or remote authentication yet."""
import json
import os
from pathlib import Path
from mcp.server.fastmcp import FastMCP
from catalog_bridge import search_catalog

mcp = FastMCP("LUDOMUNDO")

def load_catalog():
    path = Path(os.environ["LUDOMUNDO_CATALOG_PATH"])
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("games")
    if not isinstance(data, list):
        raise ValueError("Se requiere una lista de juegos o un objeto games.")
    records = []
    for row in data:
        if not isinstance(row, dict):
            continue
        if isinstance(row.get("data"), dict):
            records.append({**row["data"], "id": row.get("id")})
        else:
            records.append(row)
    return records

@mcp.tool()
def buscar_juegos(consulta: str = "", edad: str = "", material: str = "", espacio: str = "", intensidad: str = "", tipo: str = "", fuente: str = "", limite: int = 20) -> list[dict]:
    """Busca juegos existentes y devuelve sus identificadores originales. No modifica datos."""
    filters = {k:v for k,v in {"age":edad,"material":material,"space":espacio,"intensity":intensidad,"type":tipo,"source":fuente}.items() if v}
    return search_catalog(load_catalog(), consulta, filters, limite)

@mcp.tool()
def consultar_juego(identificador: str) -> dict:
    """Consulta un juego existente por su identificador exacto, sin modificarlo."""
    for game in load_catalog():
        if game.get("id") == identificador:
            return game
    return {"error": "Juego no encontrado"}

@mcp.tool()
def validar_planificacion(propuesta: dict) -> dict:
    """Valida sesiones y unidades para importación manual. No guarda datos."""
    from proposal_validation import validate_proposal
    return validate_proposal(propuesta, load_catalog())

if __name__ == "__main__":
    mcp.run(transport="stdio")
