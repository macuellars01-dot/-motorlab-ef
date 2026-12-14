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
