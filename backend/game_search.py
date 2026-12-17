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


def search_videos(query):
    """Only links returned by the Commons API. Never fetch user-supplied URLs."""
    if not isinstance(query, str) or not 1 <= len(query.strip()) <= 160:
        raise ValueError("Indica el nombre o palabras de las reglas.")
    terms = " ".join("".join(c if c.isalnum() else " " for c in query).split())
    if not terms:
        raise ValueError("Búsqueda vacía.")
    params = urllib.parse.urlencode({
        "action": "query", "format": "json", "formatversion": 2,
        "generator": "search", "gsrnamespace": 6, "gsrlimit": 8,
        "gsrsearch": terms + " filetype:video", "prop": "imageinfo",
        "iiprop": "url|mime", "maxlag": 5,
    })
    request = urllib.request.Request(
        "https://commons.wikimedia.org/w/api.php?" + params,
        headers={"User-Agent": "LUDOMUNDO/2.0 (educational video discovery; https://github.com/macuellars01-dot/-motorlab-ef)"})
    with urllib.request.urlopen(request, timeout=10) as response:
        payload = json.loads(response.read(512000))
    if "error" in payload:
        raise RuntimeError("Wikimedia Commons no disponible.")
    results = []
    seen = set()
    for page in payload.get("query", {}).get("pages", []):
        if not page.get("imageinfo"):
            continue
        info = page["imageinfo"][0]
        link = info.get("url", "")
        source = info.get("descriptionurl", "")
        media = urllib.parse.urlsplit(link)
        details = urllib.parse.urlsplit(source)
        if (media.scheme != "https" or media.netloc != "upload.wikimedia.org"
                or not media.path.startswith("/wikipedia/commons/")
                or details.scheme != "https" or details.netloc != "commons.wikimedia.org"
                or not details.path.startswith("/wiki/File:")
                or info.get("mime") not in {"video/webm","video/ogg","video/mp4"}
                or link in seen):
            continue
        seen.add(link)
        results.append({"title": page["title"].removeprefix("File:"), "url": link,
                        "source": source, "mime": info["mime"]})
    return results[:8]
