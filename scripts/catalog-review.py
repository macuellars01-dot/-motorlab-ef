"""Generate an offline comparison page using only the tracked ZIP contents."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from catalog_bridge import full_catalog


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


with zipfile.ZipFile(sys.argv[1],"a") as archive:
    folder=zipfile.Path(archive,"ludomundo/data/")
    games=full_catalog(folder)
    def page_hash(game):
        if not game.get("source") or game.get("page") in (None,""):
            return None
        return digest(json.dumps([game["source"],str(game["page"])],ensure_ascii=False,separators=(",",":")))

    entries=[[digest(key),[digest(json.dumps(game,ensure_ascii=False,sort_keys=True,
             separators=(",",":"),allow_nan=False)),page_hash(game),digest(game["title"])]] for key,game in games.items()]
    template=Path(__file__).with_suffix(".html").read_text(encoding="utf-8")
    page=template.replace("__DIGESTS__",json.dumps(entries,separators=(",",":")))
    archive.writestr("ludomundo/Comparar-RC45.html",page,compress_type=zipfile.ZIP_DEFLATED)
