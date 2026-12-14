"""Start the shipped server as an MCP client would, using a synthetic export."""
import asyncio
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def run():
    with TemporaryDirectory() as directory:
        path = Path(directory) / "catalog.json"
        game = dict(id="ef-01", title="Coordinación en parejas", description="Pases de balón",
                    material="Pelota", course="Tercero", objectives=["Coordinación"], groupings=["Parejas"],
                    videoUrl="https://private.invalid", token="private-token",
                    rules="Alternar turnos", custom={"private":"value"})
        data = json.dumps(dict(format="ludomundo-games-import-v1",games=[game]))
        path.write_text(data,encoding="utf-8")
        server = StdioServerParameters(command=sys.executable,args=["-B","backend/mcp_catalog.py"],
                                       env={"LUDOMUNDO_CATALOG_PATH":str(path)})
        async with stdio_client(server) as (read,write), ClientSession(read,write) as client:
            await client.initialize()
            tools = await client.list_tools()
            assert {tool.name for tool in tools.tools} == {"buscar_juegos","consultar_juego","validar_planificacion"}
            result = await client.call_tool("buscar_juegos",dict(consulta="balon coordinacion",material="pelota"))
            assert not result.isError and "ef-01" in str(result.content)
            filtered = await client.call_tool("buscar_juegos",dict(curso="tercero",descripcion="pases",objetivos="coordinacion",agrupamiento="parejas"))
            assert not filtered.isError and "ef-01" in str(filtered.content)
            missing = await client.call_tool("buscar_juegos",dict(curso="quinto"))
            assert not missing.isError and "ef-01" not in str(missing.content)
            result = await client.call_tool("consultar_juego",dict(identificador="ef-01"))
            assert not result.isError and "Alternar turnos" in str(result.content)
            assert "private" not in str(result)
            proposal = dict(format="ludomundo-chat-import-v1",units=[],sessions=[dict(name="EF",games=["ef-01"])])
            valid = await client.call_tool("validar_planificacion",dict(propuesta=proposal))
            assert not valid.isError and json.loads(valid.content[0].text)["saved"] is False
            proposal["sessions"][0]["games"]=["absent"]
            assert (await client.call_tool("validar_planificacion",dict(propuesta=proposal))).isError
            assert path.read_text(encoding="utf-8")==data
            path.write_text(json.dumps([game,game]),encoding="utf-8")
            assert (await client.call_tool("buscar_juegos",{})).isError
    print("OK MCP stdio discovery, search, redaction, validation, unknown and duplicate IDs, read-only")


asyncio.run(asyncio.wait_for(run(),timeout=30))
