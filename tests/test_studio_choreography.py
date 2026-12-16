import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from ludo_ai import validate_diagram_items, validate_choreography, verify_counts, validate_diagram_presentation, AIValidationError

class ChoreographyTest(unittest.TestCase):
    def proposal(self):
        return {
            "items":[
                {"kind":"blue","x":100,"y":100,"path":[{"x":200,"y":100}]},
                {"kind":"disc","x":100,"y":100,"path":[]},
                {"kind":"red","x":150,"y":100,"path":[]},
                {"kind":"ball","x":100,"y":100,"path":[]}
            ],
            "actions":[{"player":0,"action":"pick","from":0,"to":10},{"player":0,"action":"run","from":10,"to":60}],
            "transports":[{"player":0,"item":1,"from":0,"to":50},{"player":2,"item":1,"from":50,"to":100}]
        }
    def check(self,p):
        validate_diagram_items(p["items"])
        return validate_choreography(p,True)
    def test_valid(self):
        self.assertTrue(self.check(self.proposal()))
    def test_timed_transport(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[{"x":200,"y":100}],"start":50,"end":90},{"kind":"disc","x":100,"y":100,"path":[]}]
        proposal={"items":items,"actions":[],"transports":[{"item":1,"player":0,"from":40,"to":90}]}
        validate_diagram_items(items)
        validate_choreography(proposal,True)
        items[0]["start"]=95
        with self.assertRaises(AIValidationError):
            validate_diagram_items(items)
    def test_presentation(self):
        p={"presentation":{"duration":30,"captions":[{"at":0,"text":"Recoge el chino"},{"at":50,"text":"Avanza con el material"}]}}
        validate_diagram_presentation(p,True)
        p["presentation"]["captions"][1]["at"]=1
        with self.assertRaises(AIValidationError):
            validate_diagram_presentation(p,True)
        with self.assertRaises(AIValidationError):
            validate_diagram_presentation({},True)
        validate_diagram_presentation({})
    def test_stationary_gesture(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[]}]
        with self.assertRaises(AIValidationError):
            verify_counts(items,{"students":1},True)
        verify_counts(items,{"students":1},True,gestures=True)
        with self.assertRaises(AIValidationError):
            verify_counts(items,{"students":1,"moving":1},True,gestures=True)
    def test_old_proposal(self):
        p=self.proposal()
        del p["actions"],p["transports"]
        self.assertFalse(validate_choreography(p))
        with self.assertRaises(AIValidationError):
            validate_choreography(p,True)
    def test_reject_invalid_reference(self):
        p=self.proposal()
        p["actions"][0]["player"]=1
        with self.assertRaises(AIValidationError): self.check(p)
    def test_reject_overlaps(self):
        p=self.proposal()
        p["actions"][1]["from"]=5
        with self.assertRaises(AIValidationError): self.check(p)
    def test_reject_two_objects_per_player(self):
        p=self.proposal()
        p["transports"].append({"player":0,"item":3,"from":10,"to":40})
        with self.assertRaises(AIValidationError): self.check(p)
    def test_reject_distant_pickup(self):
        p=self.proposal()
        p["items"][1]["x"]=300
        with self.assertRaises(AIValidationError): self.check(p)
    def test_reject_second_distant_pickup(self):
        p=self.proposal()
        p["items"][2]["x"]=300
        with self.assertRaises(AIValidationError): self.check(p)
    def test_reject_material_trajectory(self):
        p=self.proposal()
        p["items"][1]["path"]=[{"x":130,"y":100}]
        with self.assertRaises(AIValidationError): self.check(p)

if __name__=="__main__":
    unittest.main()
