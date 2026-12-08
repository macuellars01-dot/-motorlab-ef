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


def read_reference(url):
    """Retrieve a bounded plain-text extract from an approved MediaWiki site."""
    if not isinstance(url,str) or len(url)>2000:
        raise ValueError("URL no válida.")
    u=urllib.parse.urlsplit(url)
    if u.scheme!="https" or u.netloc not in ("es.wikipedia.org","es.wikibooks.org") or not u.path.startswith("/wiki/"):
        raise ValueError("Fuente no admitida.")
    title=urllib.parse.unquote(u.path[len("/wiki/"):]).replace("_"," ")
    if not title or len(title)>300:
        raise ValueError("Título no válido.")
    params=urllib.parse.urlencode({"action":"query","prop":"extracts","explaintext":1,"exchars":6000,"titles":title,"format":"json","formatversion":2})
    req=urllib.request.Request("https://"+u.netloc+"/w/api.php?"+params,headers={"User-Agent":"LUDOMUNDO/1.0 (personal educational discovery)","Accept":"application/json"})
    with urllib.request.urlopen(req,timeout=12) as response:
        data=json.loads(response.read(200000))
    pages=data.get("query",{}).get("pages",[])
    if not pages or not pages[0].get("extract"):
        raise ValueError("La fuente no ofrece un extracto utilizable.")
    return {"title":pages[0].get("title",title),"url":url,"text":pages[0]["extract"][:6000],"status":"extract_pending_review"}
