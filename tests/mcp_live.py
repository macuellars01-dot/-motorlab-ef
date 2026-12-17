"""Integration with the isolated Compose service only."""
import asyncio
from http.client import HTTPConnection
import json
import os
import sys
import uuid
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


def post(path, headers, payload):
    conn=HTTPConnection("127.0.0.1",18765,timeout=10)
    try:
        conn.request("POST",path,json.dumps(payload),{"Content-Type":"application/json",**headers})
        response=conn.getresponse()
        response.read()
        return response.status
    finally:
        conn.close()


async def run():
    assert os.environ["COMPOSE_PROJECT_NAME"]=="ludomundo-ci"
    token=os.environ["LUDOMUNDO_READ_TOKEN"]
    assert post("/api/sync",{"X-MotorLab-Token":token},{"items":[]})==401
    assert post("/api/catalog/read",{},{"operation":"get","id":"120j-001"})==401
    assert post("/api/catalog/read",{"X-Ludo-Read":token},{"operation":"write"})==400
    server=StdioServerParameters(command=sys.executable,args=["-B","backend/mcp_catalog.py"],
        env={"LUDOMUNDO_READ_URL":"http://127.0.0.1:18765","LUDOMUNDO_READ_TOKEN":token})
    async with stdio_client(server) as (read,write), ClientSession(read,write) as client:
        await client.initialize()
        async def card(key):
            result=await client.call_tool("consultar_juego",dict(identificador=key))
            assert not result.isError
            return json.loads(result.content[0].text)
        assert (await card("120j-001"))["id"]=="120j-001"
        key="mcp-"+uuid.uuid4().hex
        assert "error" in await card(key)
        game=dict(id=key,title="Coordinación pruebaMCP",manual=True,videoUrl="https://private.invalid")
        record=dict(id=key,type="game",data=game,deleted=False,version=0,updatedAt="2026-01-01T00:00:00Z")
        assert post("/api/sync",{"X-MotorLab-Token":os.environ["MOTORLAB_TOKEN"]},{"items":[record]})==200
        assert await card(key)==dict(id=key,title=game["title"])
        found=await client.call_tool("buscar_juegos",dict(consulta="pruebamcp coordinacion"))
        assert key in str(found.content) and "private.invalid" not in str(found)
        proposal=dict(format="ludomundo-chat-import-v1",units=[],sessions=[dict(name="EF",games=[key])])
        valid=await client.call_tool("validar_planificacion",dict(propuesta=proposal))
        assert not valid.isError and json.loads(valid.content[0].text)["saved"] is False
    print("OK live MCP, base and new game, restricted credential, read-only validation")


asyncio.run(asyncio.wait_for(run(),timeout=45))
