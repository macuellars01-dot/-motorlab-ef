"""Bounded opt-in retrieval of authorized, public social video.
No cookies, login, bypass, arbitrary URL fetching or access to private networks.
The downloader can only tunnel HTTPS to platform-owned public endpoints.
"""
import ipaddress
import json
import os
from pathlib import Path
import re
import select
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time

DOMAINS={
    "facebook":("facebook.com","fb.watch","fb.me","fbcdn.net","fbsbx.com"),
    "instagram":("instagram.com","cdninstagram.com","fbcdn.net","facebook.com"),
    "tiktok":("tiktok.com","tiktokcdn.com","tiktokcdn-us.com","tiktokv.com","tiktokv.us","byteoversea.com","ibytedtos.com","ibyteimg.com","byteimg.com"),
}
MAX_RAW=32*1024*1024
MAX_COMPRESSED=8*1024*1024

def classify_download_error(stderr_text):
    """Map yt-dlp failure text to safe, user-facing Spanish guidance without leaking internals."""
    low=(stderr_text or "").lower()
    if "no module named" in low and "yt_dlp" in low:
        return "El motor de recuperación de vídeo no está instalado en el servidor. Adjunta un MP4 autorizado manualmente."
    if any(k in low for k in ("login","sign in","cookies","private","not accessible","cannot parse data","must be logged in","restricted")):
        return "Esta publicación es privada o exige inicio de sesión. Adjunta un MP4 autorizado manualmente; no se ha usado Gemini."
    if any(k in low for k in ("match-filter","duration","longer than","exceeds maximum duration")):
        return "El vídeo supera el límite de 3 minutos. Recorta el MP4 autorizado y súbelo manualmente; no se ha usado Gemini."
    if any(k in low for k in ("larger than max-filesize","file is larger","max-filesize")):
        return "El vídeo supera el límite de 32 MiB para recuperación automática. Sube un MP4 comprimido manualmente; no se ha usado Gemini."
    if any(k in low for k in ("requested format is not available","no video formats found","unsupported url")):
        return "La plataforma no ofreció un formato público compatible para este enlace. Adjunta un MP4 autorizado manualmente; no se ha usado Gemini."
    return "No se pudo obtener este vídeo público autorizado. Adjunta un MP4 autorizado; no se ha usado Gemini."

def allowed_host(host,platform):
    return isinstance(host,str) and bool(re.fullmatch(r"[a-z0-9.-]{1,253}",host)) and any(
        host==suffix or host.endswith("."+suffix) for suffix in DOMAINS.get(platform,()))

def public_addresses(host,platform):
    if not allowed_host(host,platform):
        raise ValueError("host not allowed")
    result=[]
    for family,kind,proto,_,addr in socket.getaddrinfo(host,443,type=socket.SOCK_STREAM):
        ip=ipaddress.ip_address(addr[0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback or ip.is_link_local:
            raise ValueError("nonpublic address")
        result.append((family,kind,proto,addr))
    if not result:
        raise ValueError("no address")
    return result

class Tunnel(socketserver.BaseRequestHandler):
    def handle(self):
        client=self.request
        client.settimeout(8)
        upstream=None
        try:
            head=b""
            while b"\r\n\r\n" not in head and len(head)<8192:
                chunk=client.recv(1024)
                if not chunk:return
                head+=chunk
            raw,sep,rest=head.partition(b"\r\n\r\n")
            match=re.fullmatch(rb"CONNECT ([a-zA-Z0-9.-]+):443 HTTP/1\.[01]",raw.split(b"\r\n",1)[0])
            if not sep or rest or not match:
                raise ValueError("invalid CONNECT")
            for family,kind,proto,addr in public_addresses(match[1].decode().lower(),self.server.platform):
                try:
                    upstream=socket.socket(family,kind,proto)
                    upstream.settimeout(8)
                    upstream.connect(addr)
                    break
                except OSError:
                    if upstream:upstream.close()
                    upstream=None
            if upstream is None:raise OSError("no connection")
            client.sendall(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            while time.monotonic()<self.server.deadline:
                readable,_,_=select.select([client,upstream],[],[],8)
                if not readable:break
                for src in readable:
                    data=src.recv(65536)
                    if not data:return
                    with self.server.budget_lock:
                        self.server.budget-=len(data)
                        if self.server.budget<0:return
                    (upstream if src is client else client).sendall(data)
        except (OSError,ValueError):
            try:client.sendall(b"HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n")
            except OSError:pass
        finally:
            if upstream:upstream.close()

class Proxy(socketserver.ThreadingTCPServer):
    daemon_threads=True
    block_on_close=False
    def __init__(self,platform):
        self.platform=platform
        self.deadline=time.monotonic()+105
        self.budget=96*1024*1024
        self.budget_lock=threading.Lock()
        super().__init__(("127.0.0.1",0),Tunnel)

def fetch(platform,url):
    from video_ai import social_link,fail,ffmpeg,duration,check_mp4
    if social_link(url)!=(platform,url):
        fail("Enlace de publicación no válido.")
    if os.getenv("LUDO_SOCIAL_AUTO")!="yes":
        fail("La obtención automática no está habilitada.")
    with tempfile.TemporaryDirectory(prefix="ludo-social-") as directory:
        root=Path(directory)
        raw=root/"source.mp4"
        output=root/"compressed.mp4"
        with Proxy(platform) as proxy:
            worker=threading.Thread(target=proxy.serve_forever,daemon=True)
            worker.start()
            try:
                # The child has no NAS credentials, cookies or plugin configuration.
                code="import resource,runpy; resource.setrlimit(resource.RLIMIT_FSIZE,(33554432,33554432)); runpy.run_module('yt_dlp',run_name='__main__')"
                args=[sys.executable,"-I","-c",code,
                    "--ignore-config","--no-plugin-dirs","--no-cache-dir","--no-playlist",
                    "--no-cookies","--no-cookies-from-browser","--no-js-runtimes","--no-remote-components","--no-warnings","--quiet",
                    "--proxy","http://127.0.0.1:"+str(proxy.server_address[1]),
                    "--socket-timeout","12","--retries","1","--extractor-retries","1",
                    "--max-filesize","32M","--match-filters","duration <= 180",
                    "-f","b[ext=mp4][height<=720]/b[ext=mp4]/bv*[ext=mp4][height<=720]+ba[ext=m4a]/bv*[ext=mp4]+ba/best[height<=720]/best",
                    "--merge-output-format","mp4",
                    "--print","after_move:%(uploader)j","--no-simulate",
                    "-o",str(raw),"--",url]
                try:
                    from imageio_ffmpeg import get_ffmpeg_exe
                    args[args.index("-o"):args.index("-o")]=["--ffmpeg-location",get_ffmpeg_exe()]
                except ImportError:
                    pass
                result=subprocess.run(args,cwd=root,env={"PATH":os.defpath,"HOME":str(root),
                    "LANG":"C.UTF-8","PYTHONNOUSERSITE":"1"},capture_output=True,timeout=100,check=True)
            except subprocess.CalledProcessError as exc:
                err_text=exc.stderr.decode("utf-8","replace") if isinstance(exc.stderr,(bytes,bytearray)) else str(exc.stderr or "")
                fail(classify_download_error(err_text))
            except subprocess.TimeoutExpired:
                fail("La descarga tardó demasiado. Adjunta un MP4 autorizado manualmente; no se ha usado Gemini.")
            except (OSError,subprocess.SubprocessError):
                fail("No se pudo obtener este vídeo público autorizado. Adjunta un MP4 autorizado; no se ha usado Gemini.")
            finally:
                proxy.shutdown()
                worker.join(timeout=2)
        if not raw.is_file() or raw.is_symlink() or not 16<=raw.stat().st_size<=MAX_RAW:
            fail("No se obtuvo un vídeo de hasta 32 MiB. No se ha usado Gemini.")
        with raw.open("rb") as stream:
            is_mp4=stream.read(8)[4:]==b"ftyp"
        input_args=["-f","mov"] if is_mp4 else []
        seconds=duration(raw) if is_mp4 else None
        if seconds is not None and not 0<seconds<=180:
            fail("El vídeo debe durar como máximo 3 minutos.")
        rate=max(200,min(600,int(7.5*1024*1024*8/(seconds or 60)/1000)-64))
        ffmpeg(["-xerror",*input_args,"-threads","1","-i",str(raw),"-map","0:v:0","-map","0:a:0?",
                "-map_metadata","-1","-map_chapters","-1","-vf",
                "scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2",
                "-c:v","libx264","-preset","fast","-crf","26","-pix_fmt","yuv420p",
                "-maxrate",str(rate)+"k","-bufsize",str(rate*2)+"k","-threads","1",
                "-c:a","aac","-b:a","64k","-movflags","+faststart","-fs",str(MAX_COMPRESSED),str(output)],75)
        out_seconds=duration(output)
        if seconds is None:
            seconds=out_seconds
        if not output.is_file() or output.stat().st_size>=MAX_COMPRESSED or not 0<seconds<=180 or abs(out_seconds-seconds)>0.75:
            fail("La compresión no conservó la duración completa dentro de 8 MiB.")
        ffmpeg(["-v","error","-xerror","-f","mov","-threads","1","-i",str(output),"-map","0:v:0","-f","null","-"],25)
        author=""
        try:
            from video_ai import metadata_text
            author=metadata_text(json.loads(result.stdout.decode().strip().splitlines()[-1]))
        except (ValueError,IndexError,UnicodeError):pass
        return check_mp4(output.read_bytes()),author
