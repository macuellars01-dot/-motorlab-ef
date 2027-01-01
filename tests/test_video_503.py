import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import providers as p


class VideoRetry(unittest.TestCase):
    def simulate(self, codes, media, models=("a", "b", "c"), validator=None):
        calls = []
        def send(req, timeout):
            calls.append(req.full_url.split("/models/")[1].split(":")[0])
            code = codes[len(calls)-1]
            if code:
                raise HTTPError(req.full_url, code, "", {}, io.BytesIO(b"{}"))
            return io.BytesIO(b"{}")
        parts = [{"text": "test"}] + ([media] if media else [])
        body = {"contents": [{"parts": parts}], "systemInstruction": {"parts": [{"text": "test"}]}}
        with patch.object(p, "GEMINI_MAX_ATTEMPTS", len(codes)), patch.object(p, "gemini_models", return_value=models), \
             patch.object(p, "reserve_free", return_value=(1,)) as quota, patch.object(p, "log_provider_error"), \
             patch.object(p, "log_free"), patch.object(p, "parse_text", return_value={"ok": True}), \
             patch.object(p, "log_event"), patch.object(p.time, "sleep"), patch.object(p.urllib.request, "urlopen", send):
            try:
                result = p.generate("gemini", body, "a", "test", validate_video=validator)
                self.assertTrue(result["ok"])
                if validator and codes[len(calls)-1]:
                    self.assertEqual(result["reviewStatus"],codes[len(calls)-1])
                    self.assertEqual(result["reviewIssue"],"Plan incompatible")
                    self.assertEqual(result["modelUsed"],"a")
                else:
                    self.assertEqual(codes[len(calls)-1], 0)
                    self.assertNotIn("reviewStatus",result)
            except p.ProviderNotice as exc:
                if validator:
                    self.assertIn("descartada",str(exc))
                    return calls
                self.assertIn("503" if codes[-1]==503 else "límite", str(exc))
            self.assertEqual(quota.call_count, len(calls))
        return calls

    def test_review_unavailable(self):
        for code in (503,429,504):
            self.assertEqual(self.simulate([0,code],{"videoMetadata":{}},
                             validator=lambda d:"Plan incompatible"),["a","b"])

    def test_draft_warning_and_inventory(self):
        import video_ai as v
        source=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=12)
        response=dict(game=dict.fromkeys(v.FIELDS,"Prueba"),reply="Resumen",
                      reviewIssue="Plan incompatible",reviewStatus=503,
                      plan=dict(layout="teams",movement="forward",materials={"ball":1,"cone":4},
                                lanes=2,skill="bounce"))
        with patch.object(v,"source",return_value=(source,None)), patch.object(
                p,"generate",return_value=response):
            draft=v.analyze(dict(students=24),b"test",[])
        self.assertIn("BORRADOR SIN VALIDAR. Plan incompatible",draft["warning"])
        self.assertIn("HTTP 503",draft["warning"])
        self.assertEqual(draft["plan"]["materials"]["cone"],4)
        self.assertEqual(draft["plan"]["movement"],"forward")
        self.assertEqual(draft["plan"]["skill"],"none")

    def test_review_once(self):
        issues=iter(["Error",""])
        self.assertEqual(self.simulate([0,0],{"videoMetadata":{}},validator=lambda d: next(issues)),["a","b"])

    def test_review_limit(self):
        self.assertEqual(self.simulate([0,0,0],{"videoMetadata":{}},validator=lambda d:"Error"),["a","b"])

    def test_review_pass(self):
        self.assertEqual(self.simulate([0,0],{"videoMetadata":{}},validator=lambda d:""),["a"])

    def test_inconsistent_draft(self):
        import video_ai as v
        seq=[dict(accion=a,certeza="observado") for a in
             ("lanzar balón hacia los conos","esquivar y recoger balón")]
        doc=dict(game=dict(title="Juego de eliminación con conos",description="Lanzar un balón"),
                 pedagogical=dict(secuencia=seq),plan={})
        self.assertIn("eliminación",v.video_issue(doc,24))
        doc["game"]["title"]="Lanzamientos"
        self.assertIn("Organización",v.video_issue(doc,24))
        doc["plan"]=dict(layout="teams",movement="none",materials={})
        self.assertIn("material",v.video_issue(doc,24))
        doc["plan"]["materials"]={"ball":1,"cone":4}
        self.assertEqual(v.video_issue(doc,24),"")

    def test_retrieve_evidence(self):
        import video_ai as v
        seq=[dict(accion=a,certeza="observado") for a in
             ("Lanzan pelotas","Recoge un chino","Regresa con el chino en la mano")]
        doc=dict(game=dict(title="Recogida",description="Lanzadores laterales y corredores"),
                 pedagogical=dict(secuencia=seq),plan={})
        self.assertEqual(v.video_issue(doc,24),"")

    def test_video_budget(self):
        self.assertEqual(self.simulate([503,503,503,503], {"videoMetadata":{}}), ["a","b"])

    def test_recent(self):
        import video_ai as v
        source=dict(kind="social",sha="example",sourcePage="example")
        req=dict(students=24,kind="social")
        with patch.object(v,"_RECENT",{}),patch.object(v,"source",return_value=(source,b"abc")),patch.object(v,"_proposal",return_value=dict(game={"title":"Original"},warning="")) as generate:
            def run():
                return v.analyze(req,b"test",[])
            run()["game"]["title"]="Editado"
            cached=run()
            self.assertEqual(cached["game"]["title"],"Original")
            self.assertIn("reutilizado",cached["warning"])
            self.assertEqual(generate.call_count,1)
            req["refreshAnalysis"]=True
            run()
            self.assertEqual(generate.call_count,2)
            req.update(refreshAnalysis=False,students=20)
            run()
            self.assertEqual(generate.call_count,3)
            with patch.object(v.time,"monotonic",return_value=v.time.monotonic()+7300):
                run()
            self.assertEqual(generate.call_count,4)

    def test_mp4(self):
        self.assertEqual(self.simulate([503,0], {"inlineData":{"mimeType":"video/mp4"}}), ["a","b"])

    def test_youtube(self):
        self.assertEqual(self.simulate([503,0], {"videoMetadata":{}}), ["a","b"])

    def test_limit(self):
        self.assertEqual(self.simulate([503,503], {"videoMetadata":{}}), ["a","b"])

    def test_quota(self):
        self.assertEqual(self.simulate([429], {"videoMetadata":{}}), ["a"])

    def test_text(self):
        self.assertEqual(self.simulate([503,0], None), ["a","a"])

    def test_single(self):
        self.assertEqual(self.simulate([503,0], {"videoMetadata":{}}, ["a"]), ["a","a"])


class VideoFormat(unittest.TestCase):
    def decode(self, text, video=True, finish="STOP"):
        result={"candidates":[{"finishReason":finish,"content":{"parts":[{"text":text}]}}]}
        return p.parse_text(result,"gemini",video=video)

    def test_summary_optional_only_for_video(self):
        text='{"game":{"title":"Prueba"}}'
        self.assertIn("no disponible",self.decode(text)["reply"])
        with self.assertRaises(p.ProviderNotice):
            self.decode(text,False)

    def test_wrapper(self):
        self.assertEqual(self.decode('```json\n[{"game":{"title":"X"},"reply":"Texto"}]\n```')["reply"],"Texto")

    def test_partial(self):
        for text in ('','{"game":','{"reply":"X"}','{"game":{}}','[{},{}]'):
            with self.assertRaises(p.ProviderNotice):
                self.decode(text)
        for reason in ("SAFETY","MAX_TOKENS"):
            with self.assertRaises(p.ProviderNotice):
                self.decode('{"game":{"title":"X"}}',finish=reason)


    def test_video_alias(self):
        for key in ("juego", "ficha"):
            doc=self.decode('{"%s":{"title":"X","description":"Y"},"plan":{"lanes":2}}' % key)
            self.assertEqual(doc["game"]["title"],"X")
            self.assertEqual(doc["plan"]["lanes"],2)

    def test_flat_video(self):
        doc=self.decode('{"title":"X","description":"Y","pedagogical":{"roles":[]}}')
        self.assertEqual(doc["game"],dict(title="X",description="Y"))
        self.assertIn("roles",doc["pedagogical"])

    def test_ambiguous_video(self):
        for text in ('{"ficha":{"title":"X","description":"Y"},"juego":{}}',
                     '{"title":"X"}','{"game":"X"}'):
            with self.assertRaises(p.ProviderNotice):
                self.decode(text)

    def test_video_request_schema(self):
        import video_ai as v
        source=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=12)
        response=dict(game=dict.fromkeys(v.FIELDS,"Prueba"),reply="Resumen",
                      pedagogical=dict(secuencia=[dict(paso=1,actor="Alumno",accion="Corre",
                                                       certeza="observado",material="",nota="1 s")]),
                      plan=dict(layout="rows",movement="forward",materials={"ball":1},lanes=2,skill="none"))
        with patch.object(v,"source",return_value=(source,None)), patch.object(
                p,"generate",return_value=response) as gen:
            result=v.analyze(dict(students=24),b"test",[])
        self.assertEqual(gen.call_count,1)
        schema=gen.call_args[0][1]["generationConfig"]["responseJsonSchema"]
        self.assertEqual(set(schema["required"]),{"game","plan","pedagogical","reply","contactos"})
        self.assertEqual(set(schema["properties"]["game"]["required"]),set(v.FIELDS))
        self.assertEqual(result["pedagogical"]["secuencia"][0]["accion"],"Corre")
        self.assertEqual(result["plan"]["materials"]["ball"],1)
        self.assertEqual(result["game"]["title"],"Prueba")


if __name__ == "__main__":
    unittest.main()
