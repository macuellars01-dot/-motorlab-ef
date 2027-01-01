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

if __name__=='__main__':unittest.main()
