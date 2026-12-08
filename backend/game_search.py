"""Free public MediaWiki search; discovery only, not verified game rules."""
import json
import urllib.parse
import urllib.request

def search_games(query, limit=8):
    if not isinstance(query, str) or not query.strip() or len(query)>200:
        raise ValueError("Consulta de búsqueda no válida.")
    limit=max(1,min(10,int(limit)))
    params=urllib.parse.urlencode({"action":"query","list":"search","srsearch":query.strip(),"srlimit":limit,"format":"json","utf8":1})
    results=[]
    for host in ("es.wikipedia.org","es.wikibooks.org"):
        req=urllib.request.Request("https://"+host+"/w/api.php?"+params,headers={"User-Agent":"LUDOMUNDO/1.0 (personal educational discovery)","Accept":"application/json"})
        try:
            with urllib.request.urlopen(req,timeout=10) as response:
                data=json.loads(response.read(1000000))
            for item in data.get("query",{}).get("search",[]):
                title=item.get("title","")
                if title:
                    results.append({"title":title,"url":"https://"+host+"/wiki/"+urllib.parse.quote(title.replace(" ","_"),safe=""),"status":"reference_only","source":host})
        except (OSError,ValueError):
            continue
    return results[:limit]
