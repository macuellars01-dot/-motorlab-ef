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

class TransportGeometryTests(unittest.TestCase):
    """Planificación espacial de recogidas y entregas (sin nuevas llamadas al proveedor)."""
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free"),patch("providers.log_provider_error")):
            mock.start()
            self.addCleanup(mock.stop)
        self.env = patch.dict(os.environ, {"GEMINI_API_KEY":"test-only","GEMINI_MODEL":"test-model"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.payload = {"prompt":"test","catalog":[{"id":"fixture-game"}]}
    def run_diagram(self, proposal, students):
        request=dict(self.payload, operation="generate_diagram", animated=True, choreography=True, students=students)
        with patch("providers.generate", return_value=dict(reply="Representación", proposal=proposal)):
            return chat(request)
    def test_first_pickup_moves_material_next_to_carrier(self):
        # Casa de aros verticales: el portador sostiene el aro desde el inicio
        # pero el modelo lo dejó lejos de él.
        from math import hypot
        holder=dict(kind="blue", x=100, y=100, path=[], angle=180)
        runner=dict(kind="red", x=100, y=200, path=[dict(x=300,y=200)])
        hoop=dict(kind="hoop", x=520, y=320, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[holder, runner, hoop],
                      actions=[{"player":0,"action":"hold_hoop_vertical","from":0,"to":100}],
                      transports=[{"item":2,"player":0,"from":0,"to":100}])
        out=self.run_diagram(proposal, students=2)
        self.assertTrue(any("junto al alumno" in r for r in out["choreographyRepairs"]), out["choreographyRepairs"])
        self.assertLessEqual(hypot(hoop["x"]-holder["x"], hoop["y"]-holder["y"]), 30)
        # El aro sigue vinculado al portador durante toda la acción.
        self.assertEqual(out["proposal"]["transports"][0]["player"], 0)
    def test_moving_carrier_gets_material_on_the_route(self):
        from math import hypot
        runner=dict(kind="blue", x=100, y=100, path=[dict(x=400,y=100)], start=20, end=80)
        scarf=dict(kind="scarf", x=100, y=300, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[runner, scarf],
                      actions=[{"player":0,"action":"pick","from":40,"to":60}],
                      transports=[{"item":1,"player":0,"from":40,"to":100}])
        out=self.run_diagram(proposal, students=1)
        self.assertTrue(any("junto al alumno" in r for r in out["choreographyRepairs"]))
        # El pañuelo aparece a ~12 unidades del punto de recogida (t=40 → x=200).
        self.assertLessEqual(hypot(scarf["x"]-200, scarf["y"]-100), 30)
    def test_handoff_retimes_pickup_to_drop_point(self):
        # A suelta la cuerda al final de su recorrido; B pasa por ese punto más
        # tarde y su recogida se retrasa hasta ese momento sin tocar la acción.
        a=dict(kind="blue", x=100, y=100, path=[dict(x=300,y=100)], start=0, end=50)
        b=dict(kind="red", x=300, y=40, path=[dict(x=300,y=200)], start=50, end=100)
        rope=dict(kind="rope", x=100, y=100, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[a, b, rope],
                      actions=[{"player":0,"action":"walk","from":0,"to":50},
                               {"player":1,"action":"jump_rope","from":70,"to":95}],
                      transports=[{"item":2,"player":0,"from":0,"to":50},
                                  {"item":2,"player":1,"from":50,"to":100}])
        out=self.run_diagram(proposal, students=2)
        second=out["proposal"]["transports"][1]
        self.assertGreater(second["from"], 50)
        self.assertLessEqual(second["from"], 70)
        self.assertTrue(any("retrasada" in r for r in out["choreographyRepairs"]))
        # La acción con material de B sigue cubierta por el transporte retrasado.
        self.assertLessEqual(second["from"], 70)
    def test_unrepairable_handoff_reports_concrete_cause(self):
        # La acción de B empieza demasiado pronto: retrasar la recogida dejaría
        # de cubrirla y el error explica la causa con material y distancia.
        a=dict(kind="blue", x=100, y=100, path=[dict(x=300,y=100)], start=0, end=50)
        b=dict(kind="red", x=300, y=40, path=[dict(x=300,y=200)], start=50, end=100)
        rope=dict(kind="rope", x=100, y=100, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[a, b, rope],
                      actions=[{"player":0,"action":"walk","from":0,"to":50},
                               {"player":1,"action":"jump_rope","from":55,"to":95}],
                      transports=[{"item":2,"player":0,"from":0,"to":50},
                                  {"item":2,"player":1,"from":50,"to":100}])
        with self.assertRaisesRegex(ValueError, r"alumno 2.*cuerda.*descansa donde lo suelta") as ctx:
            self.run_diagram(proposal, students=2)
        self.assertIn("unidades", str(ctx.exception))
    def test_first_pickup_retimes_preserving_rule_placement(self):
        # El aro está en el otro extremo (posición fijada por las reglas) y la
        # recogida se retrasa hasta que el corredor llega a él; el aro no se mueve.
        runner=dict(kind="blue", x=100, y=100, path=[dict(x=500,y=100)], start=0, end=100)
        hoop=dict(kind="hoop", x=500, y=120, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[runner, hoop],
                      actions=[{"player":0,"action":"run","from":0,"to":94},
                               {"player":0,"action":"hold_hoop_vertical","from":95,"to":100}],
                      transports=[{"item":1,"player":0,"from":0,"to":100}])
        out=self.run_diagram(proposal, students=1)
        cue=out["proposal"]["transports"][0]
        self.assertGreaterEqual(cue["from"], 90)
        self.assertEqual((hoop["x"], hoop["y"]), (500, 120))
        self.assertTrue(any("retrasada" in r for r in out["choreographyRepairs"]))
        # La acción de sostener (que exige el aro) sigue cubierta por el transporte.
        self.assertLessEqual(cue["from"], 95)
    def test_handoff_shifts_linked_action_to_reach_material(self):
        # Caso observado en el NAS: la recogida encadenada está lejos del punto
        # de entrega y una acción vinculada bloquea el retraso; se desplaza
        # también la acción para mantener la cobertura.
        a=dict(kind="blue", x=100, y=100, path=[dict(x=300,y=100)], start=0, end=50)
        b=dict(kind="red", x=300, y=200, path=[dict(x=300,y=20)], start=50, end=100)
        rope=dict(kind="rope", x=100, y=100, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[a, b, rope],
                      actions=[{"player":0,"action":"walk","from":0,"to":50},
                               {"player":1,"action":"jump_rope","from":60,"to":90}],
                      transports=[{"item":2,"player":0,"from":0,"to":50},
                                  {"item":2,"player":1,"from":60,"to":100}])
        out=self.run_diagram(proposal, students=2)
        second=out["proposal"]["transports"][1]
        jump=[x for x in out["proposal"]["actions"] if x["player"]==1][0]
        self.assertGreaterEqual(second["from"], 68)
        self.assertEqual((jump["from"], jump["to"]), (second["from"], 100))
        self.assertTrue(any("retrasada" in r for r in out["choreographyRepairs"]))
    def test_handoff_retunes_drop_point_to_next_carrier(self):
        # El portador anterior suelta el material en el punto de su recorrido
        # más cercano a la posición de la siguiente recogida.
        a=dict(kind="blue", x=100, y=100, path=[dict(x=500,y=100)], start=0, end=50)
        b=dict(kind="red", x=290, y=125, path=[], angle=0)
        rope=dict(kind="rope", x=100, y=100, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[a, b, rope],
                      actions=[{"player":0,"action":"walk","from":0,"to":50},
                               {"player":1,"action":"jump_rope","from":60,"to":95}],
                      transports=[{"item":2,"player":0,"from":0,"to":50},
                                  {"item":2,"player":1,"from":60,"to":100}])
        out=self.run_diagram(proposal, students=2)
        first=out["proposal"]["transports"][0]
        self.assertLess(first["to"], 50)
        self.assertTrue(any("Suelta" in r for r in out["choreographyRepairs"]))
    def test_hurdle_obstacle_is_never_moved(self):
        # El cono es obstáculo de un salto: moverlo rompería el salto, así que
        # la incoherencia se informa en lugar de repararse.
        jumper=dict(kind="blue", x=100, y=100, path=[dict(x=300,y=100)], start=0, end=100)
        cone=dict(kind="cone", x=200, y=100, path=[])
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game",
                      items=[jumper, cone],
                      actions=[{"player":0,"action":"hurdle","from":40,"to":60}],
                      transports=[{"item":1,"player":0,"from":90,"to":100}])
        with self.assertRaisesRegex(ValueError, "obstáculo"):
            self.run_diagram(proposal, students=1)
        self.assertEqual((cone["x"], cone["y"]), (200, 100))
class HoopCaveCoordinationTests(unittest.TestCase):
    """Cableado determinista del encadenado recoger → sostener → atravesar."""
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free"),patch("providers.log_provider_error")):
            mock.start()
            self.addCleanup(mock.stop)
        self.env = patch.dict(os.environ, {"GEMINI_API_KEY":"test-only","GEMINI_MODEL":"test-model"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.payload = {"prompt":"test","catalog":[{"id":"fixture-game"}]}
    def run_diagram(self, proposal, students):
        request=dict(self.payload, operation="generate_diagram", animated=True, choreography=True, students=students)
        with patch("providers.generate", return_value=dict(reply="Representación", proposal=proposal)):
            return chat(request)
    def lane(self, y, fetch, passer):
        return [
            dict(kind="blue", x=60, y=y, path=[dict(x=540, y=y)], start=0, end=55),
            dict(kind="blue", x=60, y=y, path=[dict(x=540, y=y), dict(x=60, y=y)], start=40, end=100),
        ]
    def test_hold_without_transport_gets_hoop_linked(self):
        # Modo B observado en el NAS: «hold_hoop_vertical» sin ningún transporte.
        items=self.lane(120,0,1)+[dict(kind="hoop", x=540, y=138, path=[])]
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game", items=items,
                      actions=[{"player":0,"action":"run","from":0,"to":55},
                               {"player":0,"action":"hold_hoop_vertical","from":55,"to":100},
                               {"player":1,"action":"approach_hoop","from":40,"to":83},
                               {"player":1,"action":"duck_hoop","from":84,"to":94},
                               {"player":1,"action":"pass_through_hoop","from":85,"to":89},
                               {"player":1,"action":"continue_after_hoop","from":95,"to":100}],
                      transports=[])
        out=self.run_diagram(proposal, students=2)
        # El aro se vincula al alumno que la IA designó como sostenedor y el
        # transporte cubre todo el sostener y todo el paso.
        self.assertEqual(out["proposal"]["transports"], [{"item":2,"player":0,"from":55,"to":100}])
        # El paso se mueve al cruce real: el corredor llega al aro hacia t=70.
        cues={c["action"]:(c["from"],c["to"]) for c in out["proposal"]["actions"] if c["player"]==1}
        self.assertGreaterEqual(cues["pass_through_hoop"][0], 66)
        self.assertLessEqual(cues["pass_through_hoop"][0], 72)
        # El aro del otro extremo conserva su posición (fijada por las reglas).
        self.assertEqual((items[2]["x"], items[2]["y"]), (540, 138))
    def test_partial_transport_widened_and_pass_wired_to_own_lane(self):
        # Modo A observado: el transporte no cubre el paso y además hay un aro
        # de la otra calle; el paso debe cablearse al aro de su propia calle.
        blue=self.lane(120,0,1); red=self.lane(260,0,1)
        items=blue+[dict(kind="hoop", x=540, y=138, path=[])]+red+[dict(kind="hoop", x=540, y=278, path=[])]
        proposal=dict(format="ludomundo-diagram-v1", gameId="fixture-game", items=items,
                      actions=[{"player":0,"action":"run","from":0,"to":55},
                               {"player":0,"action":"hold_hoop_vertical","from":55,"to":100},
                               {"player":1,"action":"approach_hoop","from":40,"to":73},
                               {"player":1,"action":"duck_hoop","from":74,"to":84},
                               {"player":1,"action":"pass_through_hoop","from":75,"to":79},
                               {"player":1,"action":"continue_after_hoop","from":85,"to":100},
                               {"player":3,"action":"run","from":0,"to":55},
                               {"player":3,"action":"hold_hoop_vertical","from":55,"to":100},
                               {"player":4,"action":"approach_hoop","from":40,"to":73},
                               {"player":4,"action":"duck_hoop","from":74,"to":84},
                               {"player":4,"action":"pass_through_hoop","from":75,"to":79},
                               {"player":4,"action":"continue_after_hoop","from":85,"to":100}],
                      transports=[{"item":5,"player":3,"from":80,"to":100}])
        out=self.run_diagram(proposal, students=4)
        # El aro de la calle roja se amplía para cubrir el paso de su corredor.
        red_hoop=[c for c in out["proposal"]["transports"] if c["item"]==5]
        self.assertEqual(red_hoop, [{"item":5,"player":3,"from":55,"to":100}])
        # El paso azul se cablea al aro azul con su propio sostenedor.
        blue_hoop=[c for c in out["proposal"]["transports"] if c["item"]==2]
        self.assertEqual(blue_hoop, [{"item":2,"player":0,"from":55,"to":100}])
        self.assertTrue(any("enlazado" in r or "cubierto" in r for r in out["choreographyRepairs"]))
if __name__=="__main__":
    unittest.main()

