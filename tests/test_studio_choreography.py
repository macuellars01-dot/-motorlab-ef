import sys
import unittest
import types
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
from ludo_ai import validate_diagram_items, validate_choreography, verify_counts, validate_diagram_presentation, AIValidationError, chat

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
    def test_stationary_orientation(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[],"angle":270},
               {"kind":"red","x":200,"y":100,"path":[],"angle":90}]
        validate_diagram_items(items)
        for invalid in (-1,361,True,"90",float("nan")):
            items[0]["angle"]=invalid
            with self.assertRaises(AIValidationError):
                validate_diagram_items(items)
    def test_linked_air_pass(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[]},
               {"kind":"red","x":200,"y":100,"path":[]},
               {"kind":"ball","x":100,"y":100,"path":[{"x":200,"y":100}],
                "start":20,"end":40,"passLink":{"from":0,"to":1}}]
        validate_diagram_items(items)
        for link in ({"from":0,"to":0},{"from":2,"to":1},{"from":0,"to":3},{"from":True,"to":1},None):
            items[-1]["passLink"]=link
            with self.assertRaises(AIValidationError):
                validate_diagram_items(items)
        items[-1]["passLink"]={"from":0,"to":1}
        items[-1]["path"]=[]
        with self.assertRaises(AIValidationError):
            validate_diagram_items(items)
    def test_ball_skills(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[{"x":200,"y":100}]},
               {"kind":"ball","x":100,"y":100,"path":[]}]
        proposal={"items":items,"actions":[{"player":0,"action":"dribble","from":0,"to":100}],
                  "transports":[{"item":1,"player":0,"from":0,"to":100}]}
        self.assertTrue(self.check(proposal))
        proposal["transports"][0]["to"]=50
        with self.assertRaises(AIValidationError):
            self.check(proposal)
        proposal["transports"][0]["to"]=100
        items[0]["path"]=[]
        with self.assertRaises(AIValidationError):
            self.check(proposal)
        proposal["actions"][0]["action"]="bounce"
        self.assertTrue(self.check(proposal))
        items[1]["kind"]="disc"
        with self.assertRaises(AIValidationError):
            self.check(proposal)
    def test_goal_shot(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[]},
               {"kind":"goal","x":300,"y":100,"path":[]},
               {"kind":"ball","x":100,"y":100,"path":[{"x":300,"y":100}],
                "start":25,"end":65,"shotLink":{"from":0,"goal":1,"style":"kick"}}]
        proposal={"items":items,"actions":[{"player":0,"action":"kick","from":10,"to":40}],"transports":[]}
        self.assertTrue(self.check(proposal))
        proposal["actions"][0]["to"]=20
        with self.assertRaises(AIValidationError):
            self.check(proposal)
        proposal["actions"][0]["to"]=40
        items[2]["shotLink"]["goal"]=0
        with self.assertRaises(AIValidationError):
            self.check(proposal)
    def test_low_obstacle(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[{"x":200,"y":100}]},
               {"kind":"cone","x":150,"y":100,"path":[]}]
        proposal={"items":items,"actions":[{"player":0,"action":"hurdle","from":30,"to":70}],"transports":[]}
        self.assertTrue(self.check(proposal))
        items[1]["y"]=200
        with self.assertRaises(AIValidationError):
            self.check(proposal)
    def test_video_ball_skills(self):
        from video_ai import scene, clean_plan, video_presentation
        plan={"layout":"rows","movement":"slalom","materials":{"ball":3,"disc":9},"lanes":3}
        for skill in ("bounce","dribble"):
            objects=scene(dict(plan,skill=skill),25)
            pupils=[o for o in objects if o["kind"]=="alumno"]
            balls=[o for o in objects if o["kind"]=="balon"]
            self.assertEqual(len(pupils),25)
            self.assertEqual(len(balls),3)
            self.assertEqual(len([o for o in pupils if o.get("motionCues")]),3)
            for ball in balls:
                self.assertEqual(ball["path"],[])
                carrier=next(p for p in pupils if p["id"]==ball["carryCues"][0]["player"])
                self.assertEqual(carrier["motionCues"][0]["action"],skill)
                self.assertTrue(carrier["path"])
                self.assertEqual((carrier["start"],carrier["end"]),(15,85))
                self.assertEqual((ball["carryCues"][0]["from"],ball["carryCues"][0]["to"]),(15,85))
            explanation=video_presentation(clean_plan(dict(plan,skill=skill),25),"Circuito",objects)
            self.assertEqual(explanation["duration"],24)
            self.assertEqual([c["at"] for c in explanation["presentation"]["cues"]],[0,15,35,85])
            self.assertIn("bota" if skill=="bounce" else "conducen",explanation["presentation"]["cues"][2]["text"])
        p={"layout":"pairs","movement":"pass","materials":{"ball":3},"skill":"air_pass"}
        objects=scene(p,5)
        balls=[o for o in objects if o["kind"]=="balon"]
        self.assertEqual(len(balls),3)
        self.assertEqual(len([o for o in balls if "passLink" in o]),2)
        self.assertEqual(len({n for o in balls if "passLink" in o for n in o["passLink"].values()}),4)
        self.assertEqual(clean_plan(plan,25)["skill"],"none")
        self.assertIsNone(video_presentation(clean_plan(plan,25),"Circuito",scene(plan,25)))
        explanation=video_presentation(clean_plan(p,5),"Pases",objects)
        self.assertEqual([c["at"] for c in explanation["presentation"]["cues"]],[0,25,65,85])
        with self.assertRaises(AIValidationError):
            clean_plan(dict(plan,skill="air_pass"),25)
    def test_timed_transport(self):
        items=[{"kind":"blue","x":100,"y":100,"path":[{"x":200,"y":100}],"start":50,"end":90},{"kind":"disc","x":100,"y":100,"path":[]}]
        proposal={"items":items,"actions":[],"transports":[{"item":1,"player":0,"from":40,"to":90}]}
        validate_diagram_items(items)
        validate_choreography(proposal,True)
        items[0]["start"]=95
        with self.assertRaises(AIValidationError):
            validate_diagram_items(items)
    def test_automatic_json_mode_keeps_validation(self):
        p={"format":"ludomundo-diagram-v1","gameId":"test","items":[
            {"kind":"blue","x":100,"y":100,"path":[],"start":0,"end":100},
            {"kind":"red","x":160,"y":100,"path":[],"start":0,"end":100}],
            "actions":[{"player":0,"action":"arms","from":0,"to":40}],
            "transports":[],"presentation":{"duration":20,"captions":[{"at":0,"text":"Imita los gestos"}]}}
        payload={"operation":"generate_diagram","students":2,"counts":{},"animated":True,
                 "choreography":True,"presentation":True,"provider":"gemini",
                 "prompt":"Prueba","catalog":[{"id":"test","title":"Prueba"}]}
        seen=[]
        provider=types.ModuleType("providers")
        def generate(name,body,model,key):
            seen.append(body["generationConfig"])
            return {"reply":"OK","proposal":p}
        provider.generate=generate
        with patch.dict(sys.modules,{"providers":provider}):
            self.assertEqual(chat(payload)["proposal"],p)
            self.assertEqual(seen[-1]["responseMimeType"],"application/json")
            self.assertNotIn("responseJsonSchema",seen[-1])
            chat(dict(payload,presentation=False))
            self.assertNotIn("responseJsonSchema",seen[-1])
            with self.assertRaises(AIValidationError):
                chat(dict(payload,students=3))
            p["presentation"]["captions"][0]["at"]=10
            with self.assertRaises(AIValidationError):
                chat(payload)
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

class DiagramProviderRetryTest(unittest.TestCase):
    def test_http_503_retries_with_spacing_and_falls_back_without_gpt(self):
        import io, json, os, urllib.error
        from datetime import date
        import providers
        items=[{"kind":"blue","x":100,"y":100,"angle":270,"path":[]},
               {"kind":"red","x":160,"y":100,"angle":90,"path":[]}]
        proposal={"format":"ludomundo-diagram-v1","gameId":"120j-007","items":items,
                  "actions":[{"player":0,"action":"reach_left","from":0,"to":40},
                             {"player":1,"action":"reach_right","from":0,"to":40},
                             {"player":0,"action":"balance_right","from":40,"to":100},
                             {"player":1,"action":"balance_left","from":40,"to":100}],
                  "transports":[]}
        raw=json.dumps({"candidates":[{"content":{"parts":[{"text":json.dumps({"reply":"OK","proposal":proposal})}]}}]}).encode()
        payload=dict(operation="generate_diagram",provider="gemini",students=2,counts={},
                     animated=True,choreography=True,prompt="Imitación en parejas",
                     catalog=[{"id":"120j-007","title":"El espejo","description":"Imitar los gestos del compañero"}])
        def http(code):
            return urllib.error.HTTPError("https://example.invalid",code,"test",{},io.BytesIO(b"{}"))
        cases=[([503,200],2,None),
               ([503,503,200],3,"gemini-3.1-flash-lite"),
               ([404,200],2,"gemini-3.1-flash-lite")]
        for codes,expected_calls,used_model in cases:
            effects=[io.BytesIO(raw) if code==200 else http(code) for code in codes]
            with self.subTest(codes=codes), patch.dict(os.environ,{"GEMINI_API_KEY":"test-not-real","GEMINI_MODEL":"test-model","ALLOW_GPT_FALLBACK":"no","GEMINI_FALLBACK_MODELS":""}), patch.object(providers,"reserve_free",return_value=(date.today(),)) as quota, patch.object(providers,"log_free"), patch.object(providers,"log_provider_error"), patch.object(providers.time,"sleep") as sleep, patch.object(providers.urllib.request,"urlopen",side_effect=effects) as request, patch.object(providers,"gpt") as paid:
                self.assertEqual(chat(payload)["proposal"],proposal)
                self.assertEqual(quota.call_count,expected_calls)
                self.assertEqual(request.call_count,expected_calls)
                if used_model:
                    self.assertIn("/models/"+used_model+":generateContent",request.call_args.args[0].full_url)
                expected_sleeps=sum(1 for code in codes[:-1] if code==503)
                self.assertEqual(sleep.call_count,expected_sleeps)
                paid.assert_not_called()
                body=json.loads(request.call_args.args[0].data)
                self.assertEqual(body["generationConfig"],{"responseMimeType":"application/json","maxOutputTokens":4096})
                self.assertNotIn("Para sesiones",body["systemInstruction"]["parts"][0]["text"])
        for codes in ([429],[400]):
            effects=[http(code) for code in codes]
            with self.subTest(codes=codes), patch.dict(os.environ,{"GEMINI_API_KEY":"test-not-real","GEMINI_MODEL":"test-model","ALLOW_GPT_FALLBACK":"no","GEMINI_FALLBACK_MODELS":""}), patch.object(providers,"reserve_free",return_value=(date.today(),)) as quota, patch.object(providers,"log_free"), patch.object(providers,"log_provider_error"), patch.object(providers.time,"sleep") as sleep, patch.object(providers.urllib.request,"urlopen",side_effect=effects) as request, patch.object(providers,"gpt") as paid:
                with self.assertRaises(providers.ProviderNotice):
                    chat(payload)
                self.assertEqual(quota.call_count,1)
                self.assertEqual(request.call_count,1)
                sleep.assert_not_called()
                paid.assert_not_called()
        effects=[http(503) for _ in range(4)]
        with patch.dict(os.environ,{"GEMINI_API_KEY":"test-not-real","GEMINI_MODEL":"test-model","ALLOW_GPT_FALLBACK":"no","GEMINI_FALLBACK_MODELS":""}), patch.object(providers,"reserve_free",return_value=(date.today(),)) as quota, patch.object(providers,"log_free"), patch.object(providers,"log_provider_error"), patch.object(providers.time,"sleep") as sleep, patch.object(providers.urllib.request,"urlopen",side_effect=effects) as request, patch.object(providers,"gpt") as paid:
            with self.assertRaisesRegex(providers.ProviderNotice,"varios reintentos"):
                chat(payload)
            self.assertEqual(quota.call_count,4)
            self.assertEqual(request.call_count,4)
            self.assertEqual(sleep.call_count,3)
            self.assertEqual([call.args[0] for call in sleep.call_args_list],[2,4,6])
            urls=[call.args[0].full_url for call in request.call_args_list]
            self.assertTrue(all("/models/test-model:" in url for url in urls[:2]))
            self.assertTrue(all("/models/gemini-3.1-flash-lite:" in url for url in urls[2:]))
            paid.assert_not_called()
        with patch.dict(os.environ,{"GEMINI_API_KEY":"test-not-real","GEMINI_MODEL":"test-model","ALLOW_GPT_FALLBACK":"no","GEMINI_FALLBACK_MODELS":""}), patch.object(providers,"reserve_free",side_effect=[(date.today(),),None]), patch.object(providers,"log_free"), patch.object(providers,"log_provider_error"), patch.object(providers.time,"sleep"), patch.object(providers.urllib.request,"urlopen",side_effect=[http(503)]) as request:
            with self.assertRaisesRegex(providers.ProviderNotice,"Cuota"):
                chat(payload)
            self.assertEqual(request.call_count,1)
if __name__=="__main__":
    unittest.main()
