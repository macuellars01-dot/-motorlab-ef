import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import video_ai as v
from studio_catalog import CARRYABLE_KINDS

class Retrieve(unittest.TestCase):
    def test_return(self):
        self.assertIn("chino",CARRYABLE_KINDS)
        for n in range(3,61):
            objs=v.scene(v.retrieval_plan(n),n)
            runner=objs[0]
            self.assertEqual(runner['path'][-1],dict(x=runner['x'],y=runner['y']))
            carried=[o for o in objs if o.get('carryCues')]
            self.assertEqual(len(carried),1)
            disc=carried[0]
            self.assertEqual(disc['kind'],'chino')
            self.assertEqual(disc['carryCues'],[{'player':1,'from':50,'to':100}])
            self.assertEqual(runner['path'][0],dict(x=disc['x'],y=disc['y']))
            self.assertTrue(all(o['y'] in (83,397) for o in objs if o['kind']=='balon'))

    def test_detector(self):
        game=dict(organization='Lanzadores en los laterales',groupings='',description='')
        seq=[dict(accion=a,certeza='observado') for a in ('Lanzan pelotas','Recoge un chino','Regresa con el chino')]
        def detect():
            return v.lateral_plan(game,dict(secuencia=seq),{},24,[])
        self.assertEqual(detect()['movement'],'retrieve')
        seq[1]['certeza']='inferido'
        self.assertIsNone(detect())

    def test_commit(self):
        source=dict(kind='youtube',url='https://www.youtube.com/watch?v=abcdefghijk',start=0,end=12)
        plan=v.retrieval_plan(24)
        rows=[]
        v.commit(dict(ticket=v.sign(source,24,b'test'),reviewed=True,game=dict.fromkeys(v.FIELDS,'Prueba'),plan=plan),
                 b'test',[],lambda rs,insert_only:rows.extend(rs))
        self.assertEqual(rows[1]['data']['objects'],v.scene(plan,24))
        self.assertIn('presentation',rows[1]['data'])



class RunnerRoles(unittest.TestCase):
    def simulate(self, pickup=False, throw="lanza la pelota al corredor"):
        from unittest.mock import patch
        actions=[("corredor","corre hacia los conos"),("lanzador",throw)]
        actions += ([("corredor","recoge un chino"),("corredor","regresa con el chino")]
                    if pickup else [("corredor","rodea los conos y retorna")])
        seq=[dict(actor=a,accion=b,certeza="observado") for a,b in actions]
        game=dict.fromkeys(v.FIELDS,"Prueba")
        game.update(description="Rodeando unos conos",organization="Dos equipos en filas",
                    rules="El corredor es eliminado si es golpeado por la pelota. Otra regla.")
        raw=dict(layout="rows",movement="relay",lanes=2,materials={"pelota_foam":1})
        src=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=12)
        with patch.object(v,"source",return_value=(src,None)),patch("providers.generate",
                return_value=dict(game=game,pedagogical=dict(secuencia=seq),plan=raw)):
            return v.analyze(dict(students=24),b"test",[])

    def test_screenshot(self):
        r=self.simulate()
        self.assertEqual(r["plan"]["movement"],"dodge")
        self.assertNotIn("eliminado",r["game"]["rules"])
        self.assertIn("Otra regla",r["game"]["rules"])
        self.assertTrue(any(o["kind"]=="balon" and o["path"] for o in r["objects"]))
        self.assertFalse(any(o.get("carryCues") for o in r["objects"]))

    def test_confirmed_pickup(self):
        r=self.simulate(True)
        self.assertEqual(r["plan"]["movement"],"retrieve")
        self.assertTrue(any(o.get("carryCues") for o in r["objects"]))

    def test_pass(self):
        self.assertNotEqual(self.simulate(throw="pase al corredor")["plan"]["movement"],"dodge")

class ContactEvidence(unittest.TestCase):
    def proposal(self, replay=False, **changes):
        from unittest.mock import patch
        contact=dict(instante="0:09-0:10",actor="Participante 1",certeza="observado",
                     manos_antes="sin posesión",manos_despues="posesión tras recogida",
                     objeto_en_suelo_despues="pelota de foam")
        contact.update(changes)
        seq=[dict(actor="corredor",certeza="observado",accion=a,nota=t) for a,t in [
            ("corre hacia el fondo","0-9s"),("recoge la pelota situada cerca de los conos","9-10s"),
            ("retorna al punto de partida esquivando los lanzamientos laterales","10-20s")]]
        game=dict.fromkeys(v.FIELDS,"Prueba")
        game.update(development="lo rodea y regresa",rules="si el balón toca al corredor este queda eliminado")
        doc=dict(game=game,contactos=[contact],pedagogical=dict(secuencia=seq),
                 plan=dict(layout="rows",movement="relay",lanes=2,materials={"pelota_foam":6}))
        src=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=30)
        if replay:
            seq[1].update(accion="se agacha y recoge la pelota de la pista",nota="10-11 s")
            seq[2].update(accion="corre de vuelta a su zona inicial",nota="12-15 s")
            game.update(material="pelotas de foam, conos de señalización",
                        development="recoge una pelota y regresa evitando ser golpeado por lanzamientos laterales")
            doc["plan"]["movement"]="retrieve"
        with patch.object(v,"source",return_value=(src,None)),patch("providers.generate",return_value=doc):
            return v.analyze(dict(students=24),b"test",[])

    def test_overlapping_contact(self):
        r=self.proposal(True, instante="0:09-0:11", manos_despues="chino", objeto_en_mano="chino")
        self.assertEqual(r["plan"]["movement"],"retrieve")
        self.assertTrue(any(o.get("carryCues") for o in r["objects"]))
        self.assertNotEqual(self.proposal(True, instante="0:09-0:10", objeto_en_mano="chino")["plan"]["movement"],"retrieve")

    def test_partial_preview(self):
        r=self.proposal(True, instante="0:09-0:11", manos_despues="pelota", objeto_en_mano="pelota")
        self.assertEqual(r["plan"]["movement"],"dodge")
        self.assertIn("Vista parcial",r["warning"])
        self.assertFalse(any(o.get("carryCues") for o in r["objects"]))
        self.assertEqual(sum(o["kind"]=="alumno" for o in r["objects"]),24)

    def test_uncertain_item(self):
        r=self.proposal()
        self.assertIn("sin identificar",r["warning"])
        self.assertNotIn("eliminado",r["game"]["rules"])
        self.assertEqual(r["plan"]["movement"],"retrieve")
        self.assertEqual(sum(bool(o.get("carryCues")) for o in r["objects"]),1)
        self.assertEqual(sum(o["kind"]=="alumno" for o in r["objects"]),24)

    def test_disc(self):
        self.assertIn("un chino",self.proposal(objeto_en_mano="chino")["game"]["description"])

    def test_no_assumption(self):
        for changes in (dict(objeto_en_mano="pelota"),dict(instante="0:46-0:47"),
                        dict(manos_despues="sin posesión"),dict(certeza="inferido")):
            self.assertNotEqual(self.proposal(**changes)["plan"]["movement"],"retrieve")

if __name__=='__main__':unittest.main()

class EvidenceGuard(unittest.TestCase):
    def test_incomplete_turn(self):
        game=dict.fromkeys(v.FIELDS,"Prueba")
        game.update(title="Juego de Balón Prisionero",description="Intentan eliminar a los rivales.",
                    development="Lanzan la pelota. Si un jugador es golpeado, queda eliminado [observado 5-30 s].",
                    rules="Un impacto resulta en la eliminación [observado].")
        seq=[dict(actor="A",accion="lanza pelota",certeza="observado"),
             dict(actor="B",accion="esquiva la trayectoria",certeza="observado")]
        doc=dict(game=game,pedagogical=dict(secuencia=seq),
                 plan=dict(layout="rows",movement="dodge",lanes=1,materials=dict(ball=1,cone=3)))
        self.assertIn("eliminación",v.video_issue(doc,24))
        from unittest.mock import patch
        src=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=30)
        with patch.object(v,"source",return_value=(src,None)),patch("providers.generate",return_value=doc):
            r=v.analyze(dict(students=24),b"test",[])
        self.assertNotIn("Prisionero",r["game"]["title"])
        self.assertEqual(r["game"]["development"],"Lanzan la pelota.")
        self.assertNotIn("eliminación",r["game"]["rules"])
        seq.append(dict(actor="B",accion="queda eliminado tras el impacto",certeza="observado"))
        self.assertEqual(v.video_issue(doc,24),"")

    def test_rules_only(self):
        game=dict.fromkeys(v.FIELDS,"Prueba")
        game["rules"]="Un impacto resulta en la eliminación."
        self.assertTrue(v.unsupported_elimination(game,dict(secuencia=[])))
        game["rules"]="Sin eliminación."
        self.assertFalse(v.unsupported_elimination(game,dict(secuencia=[])))
