import unittest
from unittest.mock import patch
from ludo_ai import chat


class SessionConstraints(unittest.TestCase):
    def setUp(self):
        phases={"Calentamiento":10,"Parte principal":30,"Vuelta a la calma":5}
        catalog=[dict(id=str(n),equipment={"aro":3} if n==3 else {}) for n in range(4)]
        self.payload=dict(operation="generate_session", grade=4,students=24,space="Interior",
                          stock={"aro":3,"pelota":0},materials=["aro"],required_materials=["aro"],
                          catalog=catalog,phases=phases,duration=45,count=3)
        self.entries=[dict(id=str(n),phase=phase,minutes=minutes)
                      for n,(phase,minutes) in enumerate(phases.items())]
        self.proposal=dict(format="ludomundo-chat-import-v1",units=[],
                           sessions=[dict(name="EF",games=self.entries)])
        mock=patch("providers.generate",return_value=dict(reply="ok",proposal=self.proposal))
        self.generate=mock.start()
        self.addCleanup(mock.stop)

    def test_safe_messages_for_invalid_proposals(self):
        from ludo_ai import AIValidationError
        self.entries[1]["id"]="3"
        self.entries[0]["minutes"]=9
        with self.assertRaisesRegex(AIValidationError,"Tiempos incorrectos"):
            chat(self.payload)
        self.entries[0]["id"]="unknown-private-provider-output"
        with self.assertRaisesRegex(AIValidationError,"referencias o datos no válidos") as error:
            chat(self.payload)
        self.assertNotIn("unknown-private-provider-output",str(error.exception))

    def test_single_session_prompt_and_redundant_unit(self):
        import json
        self.entries[1]["id"]="3"
        self.proposal["units"]=[dict(id="u",name="Unidad innecesaria")]
        self.proposal["sessions"][0]["unitId"]="u"
        result=chat(dict(self.payload,sessionCount=1))
        self.assertEqual(result["proposal"]["units"],[])
        self.assertNotIn("unitId",result["proposal"]["sessions"][0])
        self.assertEqual(result["proposal"]["sessions"][0]["games"],self.entries)
        self.assertTrue(result["validation"]["warnings"])
        body=self.generate.call_args.args[1]
        prompt=json.loads(body["contents"][0]["parts"][0]["text"])["prompt"]
        self.assertIn("exactamente UNA sesión independiente",prompt)
        self.assertIn("units debe ser []",prompt)
        self.assertIn("exactamente 3 juegos",prompt)
        self.assertIn("calentamiento con movimiento progresivo",prompt)

    def test_wrong_session_count_never_truncated(self):
        from copy import deepcopy
        self.entries[1]["id"]="3"
        self.proposal["sessions"].append(deepcopy(self.proposal["sessions"][0]))
        with self.assertRaisesRegex(ValueError,"Se solicitaron 1 sesiones y la IA devolvió 2"):
            chat(dict(self.payload,sessionCount=1))
        self.assertEqual(len(self.proposal["sessions"]),2)

    def test_inventory_rejected_before_provider(self):
        self.payload["stock"]["aro"]=2
        with self.assertRaises(ValueError):
            chat(self.payload)
        self.generate.assert_not_called()

    def test_invalid_grade_and_students(self):
        for key,value in (("students",0),("students",True),("grade",7),("space","")):
            with self.assertRaises(ValueError):
                chat(dict(self.payload,**{key:value}))
        self.generate.assert_not_called()

    def test_missing_required_material(self):
        with self.assertRaisesRegex(ValueError,"obligatorio"):
            chat(self.payload)

    def test_ordered_phases(self):
        self.entries[1]["id"]="3"
        self.entries.reverse()
        with self.assertRaisesRegex(ValueError,"desordenadas"):
            chat(self.payload)

    def test_class_settings_survive_generation(self):
        self.entries[1]["id"]="3"
        result=chat(self.payload)
        session=result["proposal"]["sessions"][0]
        for field in ("students","stock","duration","space","grade"):
            self.assertEqual(self.payload[field],session[field])

    def test_invalid_mandatory_selection(self):
        for ids in (["unknown"], ["1","1"], ["0","1","2","3"], ["0","1","2"]):
            with self.assertRaises(ValueError):
                chat(dict(self.payload,requiredIds=ids))
        self.generate.assert_not_called()

    def test_missing_mandatory_game(self):
        self.entries[1]["id"]="3"
        with self.assertRaisesRegex(ValueError,"juego obligatorio"):
            chat(dict(self.payload,requiredIds=["1"]))

    def test_mandatory_game_saved(self):
        self.entries[1]["id"]="3"
        result=chat(dict(self.payload,requiredIds=["3"]))
        self.assertEqual(result["proposal"]["sessions"][0]["requiredGameIds"],["3"])

    def test_unit_constraints(self):
        from copy import deepcopy
        self.entries[1]["id"]="3"
        self.proposal["units"]=[dict(id="u",name="Progresión")]
        first=self.proposal["sessions"][0]
        first["unitId"]="u"
        second=deepcopy(first)
        second["name"]="Aplicación"
        self.proposal["sessions"].append(second)
        payload=dict(self.payload,sessionCount=2,requiredIds=["0"])
        with self.assertRaises(ValueError):
            chat(payload)
        self.generate.assert_not_called()
        payload["allowRepeat"]=True
        self.assertTrue(chat(payload)["validation"]["valid"])
        payload["allowRepeat"]=False
        payload["catalog"].extend(dict(id=str(i),equipment={"aro":1}) for i in (4,5,6))
        with self.assertRaisesRegex(ValueError,"repetido"):
            chat(payload)
        for i,entry in enumerate(second["games"],4):
            entry["id"]=str(i)
        self.assertTrue(chat(payload)["validation"]["valid"])
        self.assertEqual(second["requiredGameIds"],[])
        second["games"][0]["minutes"]=9
        with self.assertRaises(ValueError):
            chat(payload)

    def test_invalid_unit_parameters(self):
        for inputs in (dict(sessionCount=True),dict(sessionCount=9),dict(allowRepeat=1)):
            with self.assertRaises(ValueError):
                chat(dict(self.payload,**inputs))
        self.generate.assert_not_called()

    def test_insufficient_distinct_material_before_provider(self):
        payload = dict(self.payload, sessionCount=2, catalog=self.payload["catalog"]+
                       [dict(id="4",equipment={}),dict(id="5",equipment={})])
        with self.assertRaisesRegex(ValueError,"material obligatorio en cada sesión"):
            chat(payload)
        self.generate.assert_not_called()

    def test_mandatory_games_can_consume_scarce_material(self):
        from ludo_ai import check_unit_materials
        resources = {"a":{"aro","pelota"}, "b":{"aro"}, "c":set(),
                     "d":set(), "e":{"pelota"}, "f":set()}
        check_unit_materials(resources, ["aro","pelota"], ["c","d"], 2, 3)
        with self.assertRaises(ValueError):
            check_unit_materials(resources, ["aro","pelota"], ["a","b"], 2, 3)

    def test_extended_inventory_and_three_required_kinds(self):
        from ludo_ai import session_candidates, check_unit_materials
        payload = dict(self.payload, stock={"aro":0,"pelota":0,"cono":8,"cuerda":12,"pica":6},
                       materials=["cono","cuerda","pica"],required_materials=["cono","cuerda","pica"])
        catalog = [dict(id="1",equipment={"cono":4}),dict(id="2",equipment={"cuerda":12}),
                   dict(id="3",equipment={"pica":6})]
        self.assertEqual(len(session_candidates(payload,catalog)),3)
        with self.assertRaises(ValueError):
            session_candidates(payload,[dict(id="1",equipment={"cono":9}),*catalog[1:]])
        with self.assertRaises(ValueError):
            session_candidates(dict(payload,stock=dict(payload["stock"],unknown=1)),catalog)
        resources = {str(i):{k} for i,k in enumerate(["cono","cuerda","pica","cono","cuerda","pica"])}
        check_unit_materials(resources,["cono","cuerda","pica"],[],2,3)
        with self.assertRaises(ValueError):
            check_unit_materials(resources,["cono","cuerda","pica"],["0","3"],2,3)

    def test_pedagogical_preferences_and_phase_intensity(self):
        prefs=dict(effort="Media",grouping="Parejas",age=9,contents="Equilibrio",
                   adaptations="Evitar esperas",avoidElimination=True)
        for g,level in zip(self.payload["catalog"],["Media","Alta","Baja","Media"]):
            g.update(intensityLevel=level,participationRisk=False)
        self.entries[1]["id"]="3"
        payload=dict(self.payload,pedagogy=prefs)
        self.assertEqual(chat(payload)["proposal"]["sessions"][0]["pedagogy"],prefs)
        self.entries[0]["id"]="1"
        with self.assertRaisesRegex(ValueError,"Intensidad"):
            chat(payload)
        self.generate.reset_mock()
        self.payload["catalog"][0]["participationRisk"]=True
        with self.assertRaisesRegex(ValueError,"eliminación"):
            chat(payload)
        self.generate.assert_not_called()
        with self.assertRaises(ValueError):
            chat(dict(payload,pedagogy=dict(prefs,age=True)))
