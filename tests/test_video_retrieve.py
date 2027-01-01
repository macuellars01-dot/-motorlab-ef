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

if __name__=='__main__':unittest.main()
