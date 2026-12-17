"""Compile the existing app artwork to the raster sizes required by PWA clients."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
with Image.open(root / "ludomundo-icon.jpg") as source:
    for size, name in [(180, "apple-touch-icon"), (192, "icon-192"), (512, "icon-512")]:
        source.resize((size, size), Image.Resampling.LANCZOS).save(root / (name + ".png"))
