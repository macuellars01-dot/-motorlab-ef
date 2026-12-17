"""Loopback HTTP test. Never use real credentials or contact a model."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
import httpx
import asyncio
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client


async def run():
    with tempfile.TemporaryDirectory() as folder:
        token=secrets.token_urlsafe(32)
        key=Path(folder)/"key"
        key.write_text(token)
        source=Path(folder)/"games.json"
        source.write_text(json.dumps([{"id":"uno","title":"Balón"}]))
        env=dict(PATH=os.defpath,LUDOMUNDO_MCP_TOKEN_FILE=str(key),
                 LUDOMUNDO_MCP_TRANSPORT="streamable-http",LUDOMUNDO_CATALOG_PATH=str(source))
        process=subprocess.Popen([sys.executable,"-B","backend/mcp_catalog.py"],env=env)
        url="http://127.0.0.1:8000/mcp"
        try:
            with httpx.Client(trust_env=False,timeout=2) as client:
                for _ in range(100):
                    assert process.poll() is None
                    try:
                        assert client.get(url).status_code==401
                        break
                    except httpx.ConnectError:
                        time.sleep(.1)
                else:
                    raise RuntimeError("No se pudo iniciar MCP local")
                assert client.get(url,headers={"Authorization":"Bearer invalid"}).status_code==401
            async with streamablehttp_client(url,headers={"Authorization":"Bearer "+token}) as (read,write,_):
                async with ClientSession(read,write) as session:
                    await session.initialize()
                    for name,args in [("buscar_juegos",dict(query="balon")),("consultar_juego",dict(id="uno"))]:
                        result=await session.call_tool(name,args)
                        assert not result.isError and "uno" in str(result.content)
            print("OK MCP HTTP authenticated, RC45 query/id, no remote access")
        finally:
            process.terminate()
            process.wait(timeout=10)


asyncio.run(asyncio.wait_for(run(),timeout=30))
