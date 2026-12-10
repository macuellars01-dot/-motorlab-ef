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
