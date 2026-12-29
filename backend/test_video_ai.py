import unittest
from unittest.mock import patch, Mock
import video_ai as v
from studio_catalog import ACTION_CHANNELS


def cue_holder_interval(holder):
    hold=[c for c in holder["motionCues"] if c["action"]=="hold_hoop_vertical"][0]
    return (hold["from"],hold["to"])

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

    def test_social_links_and_missing_file(self):
        for url,platform in (
            ("https://www.facebook.com/share/r/1dVigQa3VJ/?mibextid=x","facebook"),
            ("https://www.instagram.com/reel/Cabc123/?igsh=x","instagram"),
            ("https://vm.tiktok.com/Zxyz/","tiktok"),
            ("https://www.tiktok.com/@teacher/video/1234","tiktok")):
            self.assertEqual(v.social_link(url)[0],platform)
        for url in ("https://facebook.com.evil/share/r/abc","https://facebook.com@evil.com/reel/12","https://instagram.com/","http://vm.tiktok.com/x"):
            self.assertIsNone(v.social_link(url))
        req=dict(kind="social",url="https://www.facebook.com/share/r/1dVigQa3VJ/",consent=True,authorized=True,attribution="Autor",students=24)
        with patch.object(v,"archive_paths"),patch("providers.generate") as provider:
            with self.assertRaisesRegex(ValueError,"enlace reconocido"):
                v.analyze(req,self.secret,[])
            provider.assert_not_called()
            self.assertEqual(v.analyze(req,self.secret,[dict(id="saved-social",title="Guardado",videoSource=req["url"])])["existing"]["id"],"saved-social")
    def test_social_file_commit(self):
        import base64
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        req=dict(kind="social",url="https://www.instagram.com/reel/Abc123/?igsh=x",consent=True,authorized=True,attribution="Copia del autor",students=24,file=base64.b64encode(raw).decode())
        with patch.object(v,"archive_paths"),patch.object(v,"verify_file"),patch("providers.generate",return_value=dict(game=self.game,plan=self.plan)) as provider:
            result=v.analyze(req,self.secret,[])
            self.assertIn("inlineData",provider.call_args.args[1]["contents"][0]["parts"][1])
        with patch.object(v,"archive",return_value=("/media/videos/a.mp4","/media/images/a.jpg")):
            sync=Mock()
            saved=v.commit(dict(ticket=result["ticket"],game=self.game,plan=self.plan,reviewed=True,authorized=True,file=req["file"]),self.secret,[],sync)
            self.assertTrue(saved["localVideo"])
            self.assertEqual(sync.call_args.args[0][0]["data"]["videoSource"],"https://www.instagram.com/reel/Abc123")
    def test_meta_authorized(self):
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        with patch.dict("os.environ",{"LUDO_FACEBOOK_READ_TOKEN":"fixture"}),patch.object(v,"meta_json",return_value={"id":"123","source":"https://video.fbcdn.net/example.mp4"}),patch.object(v,"meta_download",return_value=raw):
            self.assertEqual(v.social_source({},("facebook","https://www.facebook.com/reel/123")),raw)
        with self.assertRaises(ValueError):
            v.meta_download("https://127.0.0.1/video.mp4")

    def test_metadata_public_and_unknown(self):
        with patch.object(v,"metadata_json",return_value={"author_name":"Canal <b>EF</b>","license":"Inventada"}) as call:
            m=v.metadata(dict(kind="youtube",url=self.url))
            self.assertEqual(m["author"],"Canal EF")
            self.assertEqual(m["license"],"")
            self.assertEqual(call.call_args.args[0],"https://www.youtube.com/oembed")
        with patch.dict("os.environ",{"LUDO_FACEBOOK_READ_TOKEN":""}),patch.object(v,"metadata_json") as call:
            m=v.metadata(dict(kind="social",url="https://www.facebook.com/share/r/abc/"))
            self.assertEqual(m["platform"],"Facebook")
            self.assertEqual(m["author"],"")
            self.assertEqual(m["license"],"")
            call.assert_not_called()
        with patch.object(v,"metadata_json",side_effect=OSError):
            self.assertEqual(v.metadata(dict(kind="social",url="https://vm.tiktok.com/Zxyz/"))["author"],"")
        with self.assertRaises(ValueError):
            v.metadata(dict(kind="youtube",url="https://127.0.0.1/"))
    def test_commons_metadata(self):
        data={"query":{"pages":{"1":{"imageinfo":[{"extmetadata":{"Artist":{"value":"<a>Docente</a>"},"LicenseShortName":{"value":"CC BY 4.0"}}}]}}}}
        with patch.object(v,"metadata_json",return_value=data):
            m=v.metadata(dict(kind="commons",sourcePage="https://commons.wikimedia.org/wiki/File:Video.mp4"))
            self.assertEqual(m["author"],"Docente")
            self.assertEqual(m["license"],"CC BY 4.0")
    def test_social_empty_attribution_requires_permission(self):
        import base64
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        req=dict(kind="social",url="https://www.instagram.com/reel/Abc123/",consent=True,authorized=True,students=24,file=base64.b64encode(raw).decode())
        with patch.object(v,"archive_paths"),patch.object(v,"verify_file"):
            descriptor,_=v.source(req)
            self.assertIn("permiso de copia declarado",descriptor["attribution"])
            with self.assertRaises(ValueError):
                v.source(dict(req,authorized=False))

    def test_auto_social_pending_commit(self):
        import hashlib
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        req=dict(kind="social",url="https://www.facebook.com/share/r/abc/",consent=True,authorized=True,autoAuthorized=True,students=24)
        with patch.dict("os.environ",{"LUDO_SOCIAL_AUTO":"yes"}),patch.object(v,"archive_paths"),patch.object(v,"verify_file"),patch("media_engine.fetch",return_value=(raw,"Canal EF")) as fetch,patch("providers.generate",return_value=dict(game=self.game,plan=self.plan)) as provider:
            with self.assertRaises(ValueError):
                v.analyze(dict(req,authorized=False),self.secret,[])
            fetch.assert_not_called()
            result=v.analyze(req,self.secret,[])
            self.assertIn("Canal EF",result["source"]["attribution"])
            self.assertEqual(result["source"]["pending"],hashlib.sha256(raw).hexdigest())
            self.assertIn("inlineData",provider.call_args.args[1]["contents"][0]["parts"][1])
            with patch.object(v,"archive",return_value=("/media/videos/a.mp4","/media/images/a.jpg")) as archive:
                sync=Mock()
                saved=v.commit(dict(ticket=result["ticket"],game=self.game,plan=self.plan,reviewed=True,authorized=True),self.secret,[],sync)
                self.assertTrue(saved["localVideo"])
                self.assertEqual(archive.call_args.args[0],raw)
                self.assertEqual(fetch.call_count,1)
                self.assertNotIn(result["source"]["pending"],v.PENDING)
                rows=sync.call_args.args[0]
                self.assertTrue(sync.call_args.kwargs["insert_only"])
                self.assertEqual(rows[0]["id"],"video-"+result["source"]["sha"])
                self.assertEqual(rows[0]["data"]["videoSource"],"https://www.facebook.com/share/r/abc")
                self.assertTrue(rows[0]["data"]["source"].startswith("Facebook · Vídeo autorizado"))
                self.assertEqual(rows[1]["data"]["gameId"],rows[0]["id"])
                with patch("providers.generate") as again:
                    existing=v.analyze(req,self.secret,[rows[0]["data"]])
                    self.assertEqual(existing["existing"]["id"],rows[0]["id"])
                    again.assert_not_called()
                self.assertEqual(fetch.call_count,1)
    def test_disk_cache_reuses_video_after_provider_failure_and_commit(self):
        import base64, hashlib, os
        from tempfile import TemporaryDirectory
        raw=b"\x00\x00\x00\x18ftyp"+b"x"*20
        req=dict(kind="social",url="https://www.facebook.com/share/r/abc/",consent=True,authorized=True,autoAuthorized=True,students=24)
        with TemporaryDirectory() as tmp, patch.dict(os.environ,{"LUDO_SOCIAL_AUTO":"yes","LUDO_VIDEO_CACHE_DIR":tmp}):
            with patch.object(v,"archive_paths"),patch.object(v,"verify_file"),patch("media_engine.fetch",return_value=(raw,"Canal EF")) as fetch,patch("providers.generate",side_effect=ValueError("Gemini no disponible")) as failed:
                with self.assertRaisesRegex(ValueError,"Gemini no disponible"):
                    v.analyze(req,self.secret,[])
                self.assertEqual(fetch.call_count,1)
                self.assertEqual(failed.call_count,1)
                self.assertEqual(len(list(__import__("pathlib").Path(tmp).iterdir())),2)
            v.PENDING.clear()
            with patch.object(v,"archive_paths"),patch.object(v,"verify_file"),patch("media_engine.fetch",side_effect=AssertionError("no debe descargar dos veces")) as fetch,patch("providers.generate",return_value=dict(reply="OK",game=self.game,plan=self.plan)) as provider:
                result=v.analyze(req,self.secret,[])
                self.assertEqual(fetch.call_count,0)
                self.assertIn("Canal EF",result["source"]["attribution"])
                self.assertEqual(result["source"]["pending"],hashlib.sha256(raw).hexdigest())
                self.assertEqual(base64.b64decode(provider.call_args.args[1]["contents"][0]["parts"][1]["inlineData"]["data"]),raw)
            v.PENDING.clear()
            sync=Mock()
            with patch("media_engine.fetch",side_effect=AssertionError("no debe descargar al guardar")),patch.object(v,"archive",return_value=("/media/videos/ludo-importados/a.mp4","/media/images/ludo-importados/a.jpg")):
                saved=v.commit(dict(ticket=result["ticket"],game=self.game,plan=self.plan,reviewed=True,authorized=True),self.secret,[],sync)
            self.assertTrue(saved["localVideo"])
            self.assertEqual(list(__import__("pathlib").Path(tmp).iterdir()),[])

    def test_disk_cache_limits_expiry_and_integrity(self):
        import os, time
        from pathlib import Path
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as tmp, patch.dict(os.environ,{"LUDO_VIDEO_CACHE_DIR":tmp}):
            root=Path(tmp)
            for i in range(4):
                data=b"0123456789abcdef"+bytes([i])
                v.cache_write_store(("facebook",f"https://www.facebook.com/share/r/{i}"),data,"Autor")
            self.assertEqual(len(list(root.glob("*.mp4"))),3)
            self.assertEqual(len(list(root.glob("*.json"))),3)
            link=("facebook","https://www.facebook.com/share/r/3")
            self.assertIsNotNone(v.cache_get(link))
            mp4=root/(v.cache_key(link)+".mp4")
            mp4.write_bytes(b"alterado"*4)
            self.assertIsNone(v.cache_get(link))
            v.cache_write_store(link,b"0123456789abcdefZ","Autor")
            now=time.time()
            with patch.object(v.time,"time",return_value=now+7201):
                self.assertIsNone(v.cache_get(link))
            self.assertEqual(list(root.glob("*.mp4")),[])

    def test_social_network_guard(self):
        import media_engine as m
        self.assertTrue(m.allowed_host("video.xx.fbcdn.net","facebook"))
        for host in ("facebook.com.evil.example","localhost","127.0.0.1","metadata.google.internal","instagram.com"):
            self.assertFalse(m.allowed_host(host,"facebook"))
        with patch("socket.getaddrinfo",return_value=[(2,1,6,"",("192.168.0.1",443))]):
            with self.assertRaises(ValueError):
                m.public_addresses("www.facebook.com","facebook")

    def test_engine_compression_fixture(self):
        import subprocess
        import media_engine as m
        from pathlib import Path
        from tempfile import TemporaryDirectory
        try:
            from imageio_ffmpeg import get_ffmpeg_exe
        except ImportError:
            self.skipTest("FFmpeg no instalado")
        with TemporaryDirectory() as tmp:
            src=Path(tmp)/"source.mp4"
            subprocess.run([get_ffmpeg_exe(),"-hide_banner","-v","error","-f","lavfi","-i",
                            "color=c=red:s=160x120:d=1:r=12","-c:v","libx264","-pix_fmt","yuv420p",
                            str(src)],check=True,timeout=15)
            raw=src.read_bytes()
            def fake(args,**kwargs):
                self.assertIn("--no-cookies-from-browser",args)
                self.assertIn("--no-plugin-dirs",args)
                self.assertIn("--proxy",args)
                self.assertNotIn("GEMINI_API_KEY",kwargs["env"])
                Path(args[args.index("-o")+1]).write_bytes(raw)
                return subprocess.CompletedProcess(args,0,stdout=b'"Cuenta EF"\n',stderr=b'')
            shim=Mock(run=fake,SubprocessError=subprocess.SubprocessError)
            with patch.dict("os.environ",{"LUDO_SOCIAL_AUTO":"yes"}),patch.object(m,"subprocess",shim):
                data,author=m.fetch("facebook","https://www.facebook.com/share/r/abc")
            self.assertEqual(author,"Cuenta EF")
            self.assertLess(len(data),v.MAX_VIDEO)
            v.verify_file(data)
            with self.assertRaises(ValueError):
                m.fetch("facebook","https://127.0.0.1/")

    def test_slalom_first_turn(self):
        plan=dict(layout="rows",movement="slalom",lanes=2,materials=dict(cone=10,ball=2,stick=2,goal=2))
        objects=v.scene(plan,24)
        self.assertEqual(len(objects),40)
        pupils=[o for o in objects if o["kind"]=="alumno"]
        self.assertEqual(len(pupils),24)
        active=[o for o in pupils if o["path"]]
        self.assertEqual(len(active),2)
        cones=[o for o in objects if o["kind"]=="cono"]
        self.assertEqual(len({o["y"] for o in cones}),2)
        for player,ball in zip(active,[o for o in objects if o["kind"]=="balon"]):
            self.assertEqual(len(player["path"]),len(ball["path"]))
            self.assertTrue(all(b["x"]-p["x"]==12 and b["y"]==p["y"] for p,b in zip(player["path"],ball["path"])))
        self.assertTrue(all(o["x"]>690 for o in objects if o["kind"]=="porteria"))
        for o in objects:
            for p in [o,*o["path"]]:
                self.assertTrue(20<=p["x"]<=780 and 20<=p["y"]<=460)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,lanes=1),24)

    def test_hoop_spin_relay_scene(self):
        # «Conejos en la Cueva»: 24 pupils in 4 relay lanes, 4 hoops spinning
        # around the active runner's waist, out-and-back route.
        plan=dict(layout="rows",movement="relay",lanes=4,materials=dict(hoop=4),skill="hoop_spin")
        objects=v.scene(plan,24)
        self.assertEqual(len(objects),28)
        pupils=[o for o in objects if o["kind"]=="alumno"]
        hoops=[o for o in objects if o["kind"]=="aro"]
        self.assertEqual(len(pupils),24)
        self.assertEqual(len(hoops),4)
        runners=[o for o in pupils if o.get("motionCues")]
        self.assertEqual(len(runners),4)
        for runner,hoop in zip(runners,hoops):
            self.assertEqual(runner["motionCues"],[{"action":"hoop_spin","from":0,"to":100}])
            self.assertEqual(hoop["carryCues"],[{"player":runner["id"],"from":0,"to":100}])
            self.assertEqual(hoop["path"],[])
            self.assertEqual(hoop["x"],runner["x"])
            self.assertEqual(hoop["y"],runner["y"])
            self.assertEqual(runner["path"][0],{"x":255,"y":runner["y"]})
            self.assertEqual(runner["path"][-1],{"x":220,"y":runner["y"]})
        self.assertFalse(any(o["kind"]=="balon" for o in objects))
        for o in objects:
            for p in [o,*o["path"]]:
                self.assertTrue(20<=p["x"]<=780 and 20<=p["y"]<=460)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,materials={}),24)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,movement="short"),24)

    def test_hoop_cave_vertical_scene(self):
        # «Conejos en la Cueva» real: compañeros sostienen aros verticales y el
        # corredor se aproxima, se agacha, atraviesa y continúa la vuelta.
        plan=dict(layout="rows",movement="relay",lanes=2,materials=dict(hoop=4),skill="hoop_cave")
        objects=v.scene(plan,24)
        pupils=[o for o in objects if o["kind"]=="alumno"]
        hoops=[o for o in objects if o["kind"]=="aro"]
        self.assertEqual(len(pupils),24)
        self.assertEqual(len(hoops),4)
        self.assertFalse(any("hoop_spin" in str(c) for o in pupils for c in (o.get("motionCues") or [])))
        runners=[o for o in pupils if any(c["action"]=="pass_through_hoop" for c in (o.get("motionCues") or []))]
        self.assertEqual(len(runners),2)
        holders=[o for o in pupils if o.get("motionCues")==[{"action":"hold_hoop_vertical","from":0,"to":100}]]
        self.assertEqual(len(holders),4)
        for runner in runners:
            cues=runner["motionCues"]
            self.assertEqual(cues[0]["action"],"approach_hoop")
            self.assertEqual(cues[-1]["action"],"continue_after_hoop")
            passes=[c for c in cues if c["action"]=="pass_through_hoop"]
            ducks=[c for c in cues if c["action"]=="duck_hoop"]
            self.assertEqual(len(passes),2)
            self.assertEqual(len(ducks),2)
            for p,d in zip(passes,ducks):
                self.assertTrue(d["from"]<=p["from"] and p["to"]<=d["to"])
        for hoop in hoops:
            self.assertEqual(hoop["path"],[])
            self.assertEqual(len(hoop["carryCues"]),1)
            holder=next(h for h in pupils if h["id"]==hoop["carryCues"][0]["player"])
            self.assertEqual(holder["motionCues"],[{"action":"hold_hoop_vertical","from":0,"to":100}])
            self.assertNotEqual(holder["id"],hoop["id"])
            # El portador queda detrás del aro, mirando hacia él.
            self.assertEqual(holder["x"],hoop["x"])
            self.assertGreater(holder["y"],hoop["y"])
            self.assertEqual(holder["angle"],180)
        for o in objects:
            for p in [o,*o["path"]]:
                self.assertTrue(20<=p["x"]<=780 and 20<=p["y"]<=460)
            if o.get("path"):
                self.assertGreaterEqual(len(o["path"]),2)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,materials=dict(hoop=1)),24)
        with self.assertRaises(ValueError):
            v.scene(dict(plan),5)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,movement="short"),24)
        cleaned=v.clean_plan(dict(layout="rows",movement="relay",materials=dict(hoop=4),lanes=2,skill="hoop_cave"),24)
        self.assertEqual(cleaned["skill"],"hoop_cave")

    def test_hoop_cave_relay_scene(self):
        # «Conejos en la Cueva» v4: un aro por calle en el otro extremo; el
        # primero corre a cogerlo y lo sostiene, el segundo lo atraviesa y
        # toma el relevo, el tercero repite, y los anteriores vuelven a la
        # fila. Dos relevos completos con puntos temporizados.
        plan=dict(layout="rows",movement="relay",lanes=2,materials=dict(hoop=2),skill="hoop_cave_relay")
        objects=v.scene(plan,24)
        pupils=[o for o in objects if o["kind"]=="alumno"]
        hoops=[o for o in objects if o["kind"]=="aro"]
        self.assertEqual(len(pupils),24)
        self.assertEqual(len(hoops),2)
        by_id={o["id"]:o for o in objects}
        for lane_hoop in hoops:
            # El aro queda en la línea del corredor con tamaño real: la
            # geometría base (radio 45 cm, tubo fino) ya es la de un aro de
            # gimnasio de ~90 cm; la plantilla no la exagera.
            self.assertEqual(lane_hoop.get("scale",1),1.0)
            cues=lane_hoop["carryCues"]
            self.assertEqual(len(cues),3)
            # Las entregas se producen en el mismo sitio: cada recogida sigue
            # justo a la suelta anterior.
            self.assertEqual(cues[0]["to"],74)
            self.assertGreaterEqual(cues[1]["from"],cues[0]["to"])
            self.assertGreaterEqual(cues[2]["from"],cues[1]["to"])
            fetcher=by_id[cues[0]["player"]];passer1=by_id[cues[1]["player"]];passer2=by_id[cues[2]["player"]]
            # Cada portador sostiene exactamente su intervalo de transporte.
            for holder,cue in ((fetcher,cues[0]),(passer1,cues[1]),(passer2,cues[2])):
                hold=[c for c in holder["motionCues"] if c["action"]=="hold_hoop_vertical"][0]
                # El sostener queda cubierto por su transporte (REQUIRE_CARRY).
                self.assertLessEqual(cue["from"],hold["from"])
                self.assertGreaterEqual(cue["to"],hold["to"])
            # Los pasos de los corredores quedan cubiertos por el aro y por el
            # sostenedor durante todo el intervalo.
            for passer,holder,pass_cue in ((passer1,fetcher,(58,62)),(passer2,passer1,(87,91))):
                passes=[c for c in passer["motionCues"] if c["action"]=="pass_through_hoop"]
                self.assertEqual(len(passes),1)
                self.assertEqual((passes[0]["from"],passes[0]["to"]),pass_cue)
                self.assertLessEqual(cue_holder_interval(holder)[0],passes[0]["from"])
                self.assertGreaterEqual(cue_holder_interval(holder)[1],passes[0]["to"])
            # El aro está al final del recorrido y los corredores lo alcanzan.
            far=lane_hoop["x"]
            for runner in (fetcher,passer1,passer2):
                self.assertGreater(far,runner["x"])
                self.assertTrue(any(abs(p["x"]-far)<1 and abs(p["y"]-lane_hoop["y"])<1 for p in runner["path"]))
            # Salidas coordinadas: nadie se mueve antes de su turno (puntos
            # temporizados «at») y el portador vuelve al final de la fila.
            self.assertEqual([p["at"] for p in fetcher["path"]],[0,5,36,40,74,100])
            self.assertEqual([p["at"] for p in passer1["path"]],[0,40,60,66,76,92,100])
            self.assertEqual([p["at"] for p in passer2["path"]],[0,76,88,92,96,100])
            last=fetcher["path"][-1]
            self.assertLessEqual(last["x"],min(p["x"] for p in fetcher["path"][1:4]))
        # Fila individual: cada calle espera en línea, un alumno tras otro.
        for lane_y in ({hoops[0]["y"],hoops[1]["y"]}):
            fila=[o for o in pupils if abs(o["y"]-lane_y)<1]
            self.assertEqual(len(fila),12)
            self.assertEqual(len({round(o["y"],1) for o in fila}),1,"La fila no es individual")
            xs=sorted(o["x"] for o in fila)
            self.assertTrue(all(b-a>12 for a,b in zip(xs,xs[1:])),"La fila se solapa")
        # Los canales de las acciones no entran en conflicto.
        for o in pupils:
            cues=sorted(o.get("motionCues",[]),key=lambda c:c["from"])
            for a,b in zip(cues,cues[1:]):
                if a["to"]>b["from"]:
                    shared=set(ACTION_CHANNELS[a["action"]])&set(ACTION_CHANNELS[b["action"]])
                    self.assertFalse(shared,f"{a} y {b} comparten {shared}")
        for o in objects:
            for p in [o,*o["path"]]:
                self.assertTrue(20<=p["x"]<=780 and 20<=p["y"]<=460)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,materials=dict(hoop=1)),24)
        with self.assertRaises(ValueError):
            v.scene(dict(plan,movement="slalom"),24)
        with self.assertRaises(ValueError):
            v.scene(dict(plan),3)
        cleaned=v.clean_plan(dict(layout="rows",movement="relay",materials=dict(hoop=2),lanes=2,skill="hoop_cave_relay"),24)
        self.assertEqual(cleaned["skill"],"hoop_cave_relay")
        self.assertEqual(v.SCENE_DURATIONS["hoop_cave_relay"],20)

    def test_disc_distinct_from_cone(self):
        plan=dict(layout="rows",movement="slalom",lanes=2,materials=dict(cone=4,disc=8,ball=2))
        objects=v.scene(plan,24)
        self.assertEqual(len(objects),38)
        self.assertEqual(sum(o["kind"]=="chino" for o in objects),8)
        self.assertEqual(sum(o["kind"]=="cono" for o in objects),4)
        self.assertEqual(len({o["y"] for o in objects if o["kind"]=="chino"}),2)
        from ludo_ai import validate_diagram_items,diagram_limits
        validate_diagram_items([dict(kind="disc",x=100,y=100)])
        self.assertEqual(diagram_limits(dict(students=24,counts=dict(disc=8)))["disc"],8)

    def test_extended_social_and_youtube_links(self):
        for url,platform in (
            ("https://www.facebook.com/profesorEF/videos/juego-de-aros/123456789/","facebook"),
            ("https://mobile.facebook.com/share/p/abcDEF123/","facebook"),
            ("https://www.facebook.com/share/AbC123","facebook"),
            ("https://fb.me/xyz789","facebook"),
            ("https://www.facebook.com/watch/live/?v=987654321","facebook"),
            ("https://www.facebook.com/permalink.php?story_fbid=111222&id=333444","facebook"),
            ("https://www.instagram.com/profesor.ef/reel/Cxyz789/","instagram"),
            ("https://www.tiktok.com/v/7654321","tiktok")):
            self.assertEqual(v.social_link(url)[0],platform,url)
        self.assertEqual(v.facebook_video_id("https://www.facebook.com/profesorEF/videos/juego-de-aros/123456789"),"123456789")
        self.assertEqual(v.facebook_video_id("https://www.facebook.com/permalink.php?story_fbid=111222&id=333444"),"111222")
        self.assertEqual(v.youtube_id("https://www.youtube.com/watch/?v=AbCdEf12345"),"AbCdEf12345")
        for bad in ("https://fb.me.evil/xyz","https://www.facebook.com/permalink.php?story_fbid=abc&id=123","http://mobile.facebook.com/reel/123"):
            self.assertIsNone(v.social_link(bad),bad)

    def test_clean_game_list_and_missing_warning(self):
        raw=dict(self.game)
        raw["objectives"]=["Cooperación","Agilidad"]
        raw["variants"]=""
        cleaned,missing=v.clean_game(raw,allow_missing=True)
        self.assertEqual(cleaned["objectives"],"Cooperación; Agilidad")
        self.assertEqual(missing,["variants"])
        self.assertIn("No observado",cleaned["variants"])
        with self.assertRaises(ValueError):
            v.clean_game(dict(raw,title=""),allow_missing=True)
        with self.assertRaises(ValueError):
            v.clean_game(dict(raw,variants=""),allow_missing=False)

    def test_scarf_material_and_auto_disabled_msg(self):
        objects=v.scene(dict(layout="pairs",movement="short",materials=dict(scarf=4)),8)
        self.assertEqual(sum(o["kind"]=="panuelo" for o in objects),4)
        req=dict(kind="social",url="https://www.facebook.com/share/r/abc/",consent=True,authorized=True,autoAuthorized=True,students=12)
        with patch.dict("os.environ",{"LUDO_SOCIAL_AUTO":"no"}),patch.object(v,"archive_paths"):
            with self.assertRaisesRegex(ValueError,"LUDO_SOCIAL_AUTO"):
                v.source(req)

    def test_media_engine_error_classification(self):
        import media_engine as m
        self.assertIn("privada",m.classify_download_error("ERROR: [facebook] This video is private, login required"))
        self.assertIn("3 minutos",m.classify_download_error("Video does not pass filter (duration <= 180)"))
        self.assertIn("32 MiB",m.classify_download_error("File is larger than max-filesize"))
        self.assertIn("formato",m.classify_download_error("ERROR: Requested format is not available"))
        self.assertIn("no está instalado",m.classify_download_error("ModuleNotFoundError: No module named 'yt_dlp'"))
        self.assertNotIn("secret",m.classify_download_error("secret token leaked traceback"))
        self.assertTrue(m.allowed_host("fb.me","facebook"))


class VideoFidelity(unittest.TestCase):
    def test_hoop_cave_fidelity_warnings(self):
        plan=dict(layout="teams",movement="relay",lanes=2,materials=dict(hoop=4),skill="hoop_cave")
        waist=dict(description="Los alumnos giran el aro alrededor de la cintura.",development="",rules="",organization="")
        self.assertTrue(any("aro vertical" in w for w in v.fidelity_warnings(waist,plan)))
        floor=dict(description="Saltan dentro de un aro en el suelo.",development="",rules="",organization="")
        self.assertTrue(any("aro tumbado" in w for w in v.fidelity_warnings(floor,plan)))
        vague=dict(description="Juego de relevos con aros.",development="",rules="",organization="")
        self.assertTrue(any("no describe" in w for w in v.fidelity_warnings(vague,plan)))
        good=dict(description="Un compañero sostiene el aro vertical y el corredor se agacha para atravesarlo.",development="",rules="",organization="")
        self.assertFalse(any("vertical" in w or "no describe" in w for w in v.fidelity_warnings(good,plan)))
        # hoop_spin se conserva como habilidad independiente.
        cleaned=v.clean_plan(dict(layout="teams",movement="relay",lanes=4,materials=dict(hoop=4),skill="hoop_spin"),24)
        self.assertEqual(cleaned["skill"],"hoop_spin")
        with self.assertRaises(ValueError):
            v.clean_plan(dict(layout="teams",movement="relay",lanes=4,materials=dict(hoop=4),skill="inventada"),24)

    def test_hoop_fidelity_warnings_and_catalog(self):
        plan = dict(layout="teams", movement="relay", lanes=4, materials=dict(hoop=4), skill="hoop_spin")
        bad = dict(description="Los alumnos deben atravesar el aro en el suelo.", development="", rules="", organization="")
        warnings = v.fidelity_warnings(bad, plan)
        self.assertTrue(any("aro en el suelo" in w for w in warnings))
        good = dict(description="Corren con el aro alrededor de la cintura y pasan por el aro.", development="", rules="", organization="")
        self.assertFalse(any("aro en el suelo" in w for w in v.fidelity_warnings(good, plan)))
        self.assertIn("Pañuelo", v.catalog_reference())
        # Simulated provider reply receives the shared catalog and no floor-hoop instruction.
        game = {k: "Texto revisable" for k in v.FIELDS}
        game["description"] = "Relevo por calles con aros alrededor del cuerpo."
        captured = {}
        def provider(*args):
            captured["body"] = args[1]
            # El proveedor devuelve también el modelo pedagógico universal;
            # completo y observado no genera aclaraciones ni avisos.
            return dict(reply="Observado", game=game, plan=plan, pedagogical={
                "participantes": {"numero": {"valor": 12, "certeza": "observado"},
                                  "organizacion": {"valor": "relevos por calles", "certeza": "observado"}},
                "roles": [], "materiales": [
                    {"id": "aro", "cantidad": 2, "funcion": {"valor": "transportar", "certeza": "observado"},
                     "relaciones": [], "certeza": "observado"}],
                "organizacion_espacial": {
                    "topologia": {"valor": "linea con ida y vuelta por calle", "certeza": "observado"},
                    "recorridos_permitidos": {"valor": "por la propia calle", "certeza": "observado"}},
                "acciones": [{"id": "correr", "descripcion": "corren por la calle", "certeza": "observado"}],
                "interacciones": [{"id": "relevo", "descripcion": "entrega del turno", "certeza": "observado"}],
                "secuencia": [{"paso": 1, "actor": "corredor", "accion": "corre", "material": "aro", "certeza": "observado"}],
                "cambios_estado": [{"evento": "entrega del turno", "efecto": "cambia el corredor", "certeza": "observado"}],
                "restricciones": [], "victoria": {"valor": "equipo que completa antes", "certeza": "inferido"},
                "finalizacion": {"valor": "al completar todos los relevos", "certeza": "observado"}})
        payload = dict(kind="youtube", url="https://www.youtube.com/shorts/AbCdEf12345", students=24, start=0, end=60, consent=True)
        with patch("providers.generate", side_effect=provider):
            result = v.analyze(payload, b"x"*32, [])
        instruction = captured["body"]["systemInstruction"]["parts"][0]["text"]
        self.assertIn("Catálogo compartido", instruction)
        self.assertIn("no describas aros tumbados en el suelo", instruction)
        self.assertEqual(result["warning"], "")
