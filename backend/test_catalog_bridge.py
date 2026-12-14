import unittest
from catalog_bridge import search_catalog
from proposal_validation import validate_proposal

class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.games = [{"id":"test-a","title":"Coordinación","material":"Aros","description":"Saltos cooperativos"},{"id":"test-b","title":"Coordinación","visibility":"review"},{"id":"test-c","title":"Equilibrio","needsReview":True}]
    def test_search(self):
        self.assertEqual([g["id"] for g in search_catalog(self.games,"coordinacion",{"material":"aros"})],["test-a"])
    def test_combined_pedagogical_fields(self):
        game = dict(self.games[0], course="Tercero", objectives=["Coordinación"], groupings=["Parejas"])
        filters = dict(course="tercero", description="saltos", objectives="coordinacion", groupings="parejas")
        result = search_catalog([game, self.games[2]], "tercero", filters)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["id"], "test-a")
        self.assertEqual(result[0]["objectives"], ["Coordinación"])
        self.assertEqual(result[0]["groupings"], ["Parejas"])
        self.assertEqual(result[0]["course"], "Tercero")
        self.assertEqual(search_catalog([game], "", dict(filters, course="quinto")), [])

    def test_hidden(self):
        self.assertNotIn("test-b",[g["id"] for g in search_catalog(self.games)])
    def test_unknown(self):
        with self.assertRaises(ValueError):
            validate_proposal({"format":"ludomundo-chat-import-v1","units":[],"sessions":[{"name":"Prueba","games":["unknown"]}]},self.games)
    def test_review(self):
        p={"format":"ludomundo-chat-import-v1","units":[],"sessions":[{"name":"Prueba","games":["test-c"]}]}
        result=validate_proposal(p,self.games)
        self.assertTrue(result["warnings"])
        self.assertFalse(result["saved"])


class LiveCatalog(unittest.TestCase):
    def test_patch_order_and_overlay(self):
        import json
        import re
        from pathlib import Path
        from catalog_bridge import packaged_catalog, read_operation
        root=Path(__file__).resolve().parents[1]
        folder=root/"data"
        self.assertEqual(json.loads((folder/"catalog-read-order.json").read_text()),
                         re.findall(r"data/(catalog_patch_[\w.-]+\.json)",(root/"app.js").read_text()))
        self.assertEqual(len(packaged_catalog(folder)),2724)
        item=dict(id="120j-001",title="Otra ficha",token="private",imageUrls=["private"])
        query=dict(operation="get",id=item["id"])
        result=read_operation(query,folder,[dict(id=item["id"],deleted=False,data=item)])
        self.assertEqual(result,dict(id=item["id"],title=item["title"]))
        self.assertNotEqual(read_operation(query,folder,[])["title"],item["title"])
        with self.assertRaises(ValueError):
            read_operation(dict(operation="save"),folder,[])


class Planning45(unittest.TestCase):
    def test_strict_plans(self):
        from catalog_bridge import validate_mcp
        games = [dict(id="ef-1", title="Pista", objectives="Equilibrio",groupings="Parejas")]
        self.assertTrue(search_catalog(games, "ef-1 equilibrio parejas"))
        item = dict(id="ef-1",minutes=10,phase="Calentamiento")
        session = dict(id="s",name="A",duration=10,games=[item])
        def check(*rows):
            return validate_mcp(dict(format="ludomundo-chat-import-v1",units=[],sessions=list(rows)), games)
        self.assertFalse(check(session)["saved"])
        for rows in [(session,session),(dict(session,duration=11),),(dict(session,unitId="x"),),
                     (dict(session,games=[]),),(dict(session,games=[dict(item,minutes=True)]),),
                     (dict(session,games=[dict(item,phase="Otra")]),),
                     (dict(session,duration=20,games=[dict(item,phase="Parte principal"),item]),)]:
            with self.assertRaises(ValueError):
                check(*rows)
        games[0]["visibility"]="reference"
        with self.assertRaises(ValueError):
            check(session)


class AiCatalog(unittest.TestCase):
    def setUp(self):
        self.index = {"a":dict(id="a",title="Original",description="Texto real",age="Primaria",
                               material="Aros",space="Exterior",intensity="Media",
                               rules="Quien pierde queda fuera",imageUrls=["https://private.invalid/a.jpg"]),
                      "b":dict(id="b",title="Pendiente",needsReview=True)}
    def test_authoritative_fields_and_no_private_media(self):
        from catalog_bridge import ai_catalog
        result=ai_catalog(dict(catalog=[dict(id="a",title="Falso",description="Inventado",
                                             source="https://fake.invalid")]),self.index)
        self.assertEqual(result["catalog"][0]["title"],"Original")
        self.assertEqual(result["catalog"][0]["description"],"Texto real")
        self.assertNotIn("imageUrls",result["catalog"][0])
        self.assertNotIn("fake.invalid",str(result))
        self.assertTrue(ai_catalog(dict(catalog=[dict(id="b")]),self.index)["catalog"][0]["needsReview"])
    def test_unknown_duplicate_and_pending(self):
        from catalog_bridge import ai_catalog, CatalogMismatch
        for ids in (["missing"],["a","a"],["a"]*49):
            with self.assertRaises(CatalogMismatch):
                ai_catalog(dict(catalog=[dict(id=i) for i in ids]),self.index)
        with self.assertRaises(CatalogMismatch):
            ai_catalog(dict(operation="generate_session",catalog=[dict(id="b")]),self.index)
    def test_temporary_exclusion_and_seated_cooldown(self):
        from catalog_bridge import ai_catalog, CatalogMismatch
        for rules,risk in (
                ("Si te da, tienes que sentarte. Podrás levantarte cuando cojas un balón",True),
                ("El niño que ha perdido se sale del camino y empieza el siguiente",True),
                ("Todos sentados en círculo para relajarse",False)):
            card=dict(self.index["a"],description="Actividad",rules=rules)
            supplied=dict(id="a",age="Primaria",material="Aros",space="Exterior",
                          intensity="Media",equipment={"aro":2},intensityLevel="Media",
                          participationRisk=risk)
            result=ai_catalog(dict(operation="generate_session",catalog=[supplied],pedagogy={}),{"a":card})
            self.assertEqual(result["catalog"][0]["participationRisk"],risk)

    def test_stale_inputs_and_derived_pedagogy(self):
        from catalog_bridge import ai_catalog, CatalogMismatch
        g=dict(id="a",age="Primaria",material="Aros",space="Exterior",intensity="Media",
               equipment={"aro":2},intensityLevel="Media",participationRisk=True)
        payload=dict(operation="generate_session",catalog=[g],pedagogy={})
        self.assertEqual(ai_catalog(payload,self.index)["catalog"][0]["equipment"],{"aro":2})
        for change in (dict(material="Sin material"),dict(intensityLevel="Baja"),dict(participationRisk=False)):
            with self.assertRaises(CatalogMismatch):
                ai_catalog(dict(payload,catalog=[dict(g,**change)]),self.index)
