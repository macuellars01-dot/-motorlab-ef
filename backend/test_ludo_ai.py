import io
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from ludo_ai import chat

class AdapterTests(unittest.TestCase):
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free"),patch("providers.log_provider_error")):
            mock.start()
            self.addCleanup(mock.stop)
        self.env = patch.dict(os.environ, {"GEMINI_API_KEY":"test-only","GEMINI_MODEL":"test-model"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.payload = {"prompt":"test","catalog":[{"id":"fixture-game"}]}
    def run_proposal(self, proposal):
        result = {"candidates":[{"content":{"parts":[{"text":json.dumps({"reply":"ok","proposal":proposal})}]}}]}
        with patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps(result).encode())):
            return chat(self.payload)
    def test_valid_diagram(self):
        p={"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":60,"y":100,"tx":500,"ty":100}]}
        self.assertEqual(self.run_proposal(p)["proposal"],p)
    def test_diagram_generation_schema_and_exact_counts(self):
        request=dict(self.payload,operation="generate_diagram",animated=True,students=24,
                     counts=dict(blue=12,red=12,moving=24,ball=6,hoop=12))
        players=[dict(kind="blue" if i<12 else "red",x=30+(i%12)*40,y=80 if i<12 else 200,
                      path=[dict(x=30+(i%12)*40,y=110 if i<12 else 230)])
                 for i in range(24)]
        items=players+[dict(kind="ball",x=40+i*70,y=150,path=[]) for i in range(6)]
        items += [dict(kind="hoop",x=30+i*40,y=300,path=[]) for i in range(12)]
        proposal=dict(format="ludomundo-diagram-v1",gameId="fixture-game",items=items)
        with patch("providers.generate",return_value=dict(reply="Representación",proposal=proposal)) as generate:
            self.assertEqual(len(chat(request)["proposal"]["items"]),42)
            config=generate.call_args.args[1]["generationConfig"]
            # The deployed adapter intentionally uses JSON mode after real
            # Gemini schema-complexity errors. Strict bounds remain local.
            self.assertEqual(config["responseMimeType"],"application/json")
            self.assertNotIn("responseJsonSchema",config)
            self.assertEqual(generate.call_count,1)
        from copy import deepcopy
        for invalid in (dict(x=30,y=346),dict(x=14,y=80),dict(x="30",y=80),[30,80],dict(x=30)):
            bad=deepcopy(proposal)
            bad["items"][0]["path"]=[invalid]
            with patch("providers.generate",return_value=dict(reply="Representación",proposal=bad)) as generate:
                with self.assertRaisesRegex(ValueError,"Punto de trayectoria no válido"):
                    chat(request)
                self.assertEqual(generate.call_count,1)
        bad=deepcopy(proposal)
        bad["items"].pop()
        with patch("providers.generate",return_value=dict(reply="Representación",proposal=bad)), self.assertRaisesRegex(ValueError,"cantidades"):
            chat(request)
        for key,value,message in (("x",586,"Coordenada"),("kind","unknown","Elemento"),("path",[dict(x=30,y=110)]*13,"Trayectoria")):
            bad=deepcopy(proposal)
            bad["items"][0][key]=value
            with patch("providers.generate",return_value=dict(reply="Representación",proposal=bad)), self.assertRaisesRegex(ValueError,message):
                chat(request)
        bad=deepcopy(proposal)
        bad["gameId"]="another-game"
        with patch("providers.generate",return_value=dict(reply="Representación",proposal=bad)), self.assertRaisesRegex(ValueError,"inexistente"):
            chat(request)

    def test_unknown_game(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-chat-import-v1","units":[],"sessions":[{"name":"EF","games":[{"id":"unknown"}]}]})
    def test_unit_links(self):
        plan = dict(format="ludomundo-chat-import-v1", units=[dict(id="u", name="EF")],
                    sessions=[dict(name="S", unitId="u", games=[
                        dict(id="fixture-game", phase=phase, minutes=minutes)
                        for phase, minutes in (("Calentamiento",10),("Parte principal",30),("Vuelta a la calma",5))])])
        self.assertEqual(self.run_proposal(plan)["proposal"], plan)
        plan["sessions"][0]["unitId"] = "otra"
        with self.assertRaises(ValueError):
            self.run_proposal(plan)

    def test_chat_plan_requires_ordered_phases_and_exact_time(self):
        from copy import deepcopy
        activities = [dict(id="fixture-game",phase=phase,minutes=minutes)
                      for phase,minutes in (("Calentamiento",10),("Parte principal",30),("Vuelta a la calma",5))]
        session = dict(name="EF",duration=45,games=activities)
        def plan(*sessions):
            return dict(format="ludomundo-chat-import-v1",units=[],sessions=list(sessions))
        self.assertEqual(self.run_proposal(plan(session))["proposal"],plan(session))
        for invalid in (dict(session,duration=44),dict(session,duration="45"),
                        dict(session,games=activities[:2]),dict(session,games=activities[::-1]),
                        dict(session,games=[dict(activities[0],minutes=True),*activities[1:]]),
                        dict(session,games=[dict(activities[0],minutes=181),*activities[1:]])):
            with self.assertRaises(ValueError):
                self.run_proposal(plan(invalid))
        with self.assertRaises(ValueError):
            self.run_proposal(plan(dict(session,id="duplicate"),dict(deepcopy(session),id="duplicate")))

    def test_empty_unit(self):
        with self.assertRaises(ValueError):
            self.run_proposal(dict(format="ludomundo-chat-import-v1", units=[dict(id="u",name="EF")], sessions=[]))

    def test_invalid_coordinate(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":900,"y":100}]})
    def test_incomplete_destination(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":60,"y":100,"tx":500}]})
    def test_original_game_review(self):
        g=self.run_proposal({"format":"ludomundo-games-import-v1","games":[{"id":"invented","title":"fixture","description":"Descripción","video":"invented","videoSource":"invented"}]})["proposal"]["games"][0]
        self.assertNotIn("id",g)
        self.assertNotIn("video",g)
        self.assertNotIn("videoSource",g)
        self.assertTrue(g["needsReview"])
    def test_explicit_game_creation_schema_and_review(self):
        for prompt in ("Crea un juego original de Educación Física para 24 alumnos",
                       "Prepara una ficha a partir de estas reglas aportadas por el usuario."):
            game=dict(title="Ejemplo de prueba",description="Descripción",id="inventado")
            result=dict(reply="Ficha",proposal=dict(format="ludomundo-games-import-v1",games=[game]))
            with patch("providers.generate",return_value=result) as generate:
                output=chat(dict(self.payload,prompt=prompt))
                schema=generate.call_args.args[1]["generationConfig"]["responseJsonSchema"]
                self.assertEqual(schema["properties"]["proposal"]["properties"]["format"]["enum"],
                                 ["ludomundo-games-import-v1"])
                self.assertTrue(output["proposal"]["games"][0]["needsReview"])
                self.assertNotIn("id",output["proposal"]["games"][0])
        for invalid in (None,dict(format="unknown",games=[]),dict(format="ludomundo-chat-import-v1",sessions=[],units=[])):
            with patch("providers.generate",return_value=dict(reply="Texto",proposal=invalid)), self.assertRaisesRegex(ValueError,"ficha de juego importable"):
                chat(dict(self.payload,prompt="Crea un juego original de Educación Física"))

    def test_game_fields(self):
        for invalid in [None, [], ["bad"], [{"title":"Sin descripción"}],
                        [{"title":"X","description":{"bad":1}}], [{"title":"X","description":"Y"}]*11]:
            with self.assertRaises(ValueError):
                self.run_proposal(dict(format="ludomundo-games-import-v1", games=invalid))
        valid = dict(title="X", description="Y", rules=["Turnos","Pases"],
                     id="invented", source="invented", autor="invented", page="42", needsReview=False)
        result = self.run_proposal(dict(format="ludomundo-games-import-v1", games=[valid]))
        self.assertEqual(result["proposal"]["games"],[dict(title="X", description="Y",
            rules="Turnos; Pases", source="Creación original mediante IA", needsReview=True)])

    def test_source_credentials_rejected_before_provider(self):
        for url in ("https://user:pass@example.invalid/rules", "file:///etc/passwd"):
            with patch("providers.generate") as generate, self.assertRaises(ValueError):
                chat(dict(self.payload,sourceUrl=url))
            generate.assert_not_called()

    def test_quota_no_fallback(self):
        with patch("urllib.request.urlopen",side_effect=HTTPError("https://example.invalid",429,"quota",{},None)) as mock:
            with self.assertRaisesRegex(ValueError,"límite de solicitudes.*desactivado"):
                chat(self.payload)
            self.assertEqual(mock.call_count,1)

    def test_opt_in_response_cache_saves_quota(self):
        import ludo_ai
        ludo_ai._RESPONSE_CACHE.clear()
        payload = dict(self.payload, cache=True)
        with patch("providers.generate", return_value=dict(reply="Cached", proposal=None)) as gen:
            first = chat(payload)
            second = chat(payload)
            self.assertEqual(gen.call_count, 1)
            self.assertNotIn("cacheHit", first)
            self.assertTrue(second["cacheHit"])
            self.assertEqual(second["reply"], "Cached")
            # Different prompt misses cache
            chat(dict(payload, prompt="Otra consulta distinta"))
            self.assertEqual(gen.call_count, 2)
        ludo_ai._RESPONSE_CACHE.clear()
if __name__=="__main__":
    unittest.main()

