import unittest
from unittest.mock import patch, Mock
import video_ai as v

class VideoAI(unittest.TestCase):
    def setUp(self):
        self.secret=b"x"*32
        self.url="https://www.youtube.com/shorts/AbCdEf12345"
        self.payload=dict(kind="youtube",url=self.url,students=24,start=0,end=60,consent=True)
        self.game={k:"Texto revisable" for k in v.FIELDS}
        self.plan=dict(layout="pairs",movement="short",materials=dict(ball=6,hoop=12))
    def test_links(self):
        self.assertEqual(v.youtube_id(self.url),"AbCdEf12345")
        self.assertEqual(v.youtube_id("https://youtu.be/AbCdEf12345?si=example"),"AbCdEf12345")
        for url in ("http://youtube.com/watch?v=AbCdEf12345","https://youtube.com.evil/shorts/AbCdEf12345","https://evil@youtube.com/shorts/AbCdEf12345","https://youtube.com:443/shorts/AbCdEf12345"):
            self.assertIsNone(v.youtube_id(url))
        with self.assertRaises(ValueError):
            v.source(dict(self.payload,end=181))
    def test_geometry(self):
        for layout in v.LAYOUTS:
            for movement in v.MOVEMENTS:
                objects=v.scene(dict(self.plan,layout=layout,movement=movement),24)
                self.assertEqual(len(objects),42)
                self.assertEqual(sum(o["kind"]=="alumno" for o in objects),24)
                for obj in objects:
                    for p in [obj,*obj["path"]]:
                        self.assertTrue(20<=p["x"]<=780 and 20<=p["y"]<=460)
        with self.assertRaises(ValueError):
            v.scene(dict(self.plan,materials={"hoop":100}),24)
    def test_analyze_and_commit(self):
        with patch("providers.generate",return_value=dict(reply="Observado",game=self.game,plan=self.plan)) as provider:
            result=v.analyze(self.payload,self.secret,[])
            args=provider.call_args.args
            self.assertEqual(args[0],"gemini")
            self.assertEqual(args[1]["contents"][0]["parts"][1]["fileData"]["fileUri"],"https://www.youtube.com/watch?v=AbCdEf12345")
            self.assertEqual(provider.call_count,1)
        sync=Mock()
        request=dict(ticket=result["ticket"],game=self.game,plan=self.plan,reviewed=True)
        saved=v.commit(request,self.secret,[],sync)
        self.assertTrue(saved["saved"])
        self.assertFalse(saved["localVideo"])
        rows=sync.call_args.args[0]
        self.assertEqual(len(rows),2)
        self.assertTrue(sync.call_args.kwargs["insert_only"])
        self.assertEqual(rows[1]["data"]["gameId"],rows[0]["id"])
        self.assertTrue(rows[0]["data"]["needsReview"])
        self.assertEqual(len(rows[1]["data"]["objects"]),42)
        self.assertFalse(v.commit(request,self.secret,[rows[0]["data"]],sync)["saved"])
        self.assertEqual(sync.call_count,1)
        with self.assertRaises(ValueError):
            v.commit(dict(request,ticket=result["ticket"]+"x"),self.secret,[],sync)
        with self.assertRaises(ValueError):
            v.commit(dict(request,reviewed=False),self.secret,[],sync)
    def test_authorized_and_duplicate(self):
        with patch("providers.generate") as provider:
            result=v.analyze(self.payload,self.secret,[dict(id="real",title="Already there",videoUrl=self.url)])
            self.assertEqual(result["existing"]["id"],"real")
            provider.assert_not_called()
        with self.assertRaises(ValueError):
            v.source(dict(kind="file",consent=True,authorized=False))
        with self.assertRaises(ValueError):
            v.commons_video("https://127.0.0.1/file.mp4","https://commons.wikimedia.org/wiki/File:file.mp4")
    def test_file_archive_commit(self):
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        import base64, hashlib
        desc=dict(kind="file",sha=hashlib.sha256(raw).hexdigest(),attribution="Propio")
        req=dict(ticket=v.sign(desc,24,self.secret),game=self.game,plan=self.plan,reviewed=True,authorized=True,file=base64.b64encode(raw).decode())
        with patch.object(v,"archive",return_value=("/media/videos/ludo-importados/a.mp4","/media/images/ludo-importados/a.jpg")) as archive:
            sync=Mock()
            self.assertTrue(v.commit(req,self.secret,[],sync)["localVideo"])
            self.assertEqual(sync.call_args.args[0][0]["data"]["videoUrl"],"/media/videos/ludo-importados/a.mp4")
            self.assertEqual(sync.call_args.args[0][0]["data"]["imageUrls"],["/media/images/ludo-importados/a.jpg"])
            with self.assertRaises(ValueError):
                v.commit(dict(req,file=base64.b64encode(raw+b"changed").decode()),self.secret,[],sync)
            self.assertEqual(archive.call_count,1)

    def test_real_mp4_archive(self):
        import hashlib, subprocess
        from pathlib import Path
        from tempfile import TemporaryDirectory
        try:
            from imageio_ffmpeg import get_ffmpeg_exe
        except ImportError:
            self.skipTest("FFmpeg no instalado")
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            videos,images=root/"videos",root/"images"
            videos.mkdir();images.mkdir()
            src=root/"synthetic.mp4"
            subprocess.run([get_ffmpeg_exe(),"-hide_banner","-v","error","-f","lavfi","-i",
                            "color=c=red:s=160x120:d=1:r=12","-c:v","libx264","-pix_fmt","yuv420p",
                            str(src)],check=True,timeout=15)
            raw=src.read_bytes()
            v.verify_file(raw)
            sha=hashlib.sha256(raw).hexdigest()
            with patch.object(v,"archive_paths",return_value=(videos,images)):
                url,poster=v.archive(raw,dict(sha=sha))
                self.assertEqual(url,"/media/videos/ludo-importados/"+sha+".mp4")
                self.assertEqual(poster,"/media/images/ludo-importados/"+sha+"-poster.jpg")
                result=videos/(sha+".mp4")
                picture=images/(sha+"-poster.jpg")
                self.assertEqual(v.duration(result),1)
                self.assertTrue(picture.read_bytes().startswith(b"\xff\xd8"))
                self.assertEqual(v.archive(raw,dict(sha=sha)),(url,poster))
                self.assertEqual(len(list(videos.iterdir())),1)
                self.assertEqual(len(list(images.iterdir())),1)
