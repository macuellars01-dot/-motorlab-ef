import unittest
from catalog_bridge import search_catalog
from proposal_validation import validate_proposal

class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.games = [{"id":"test-a","title":"Coordinación","material":"Aros","description":"Saltos cooperativos"},{"id":"test-b","title":"Coordinación","visibility":"review"},{"id":"test-c","title":"Equilibrio","needsReview":True}]
    def test_search(self):
        self.assertEqual([g["id"] for g in search_catalog(self.games,"coordinacion",{"material":"aros"})],["test-a"])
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
