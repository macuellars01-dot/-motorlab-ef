import json,sys,subprocess,unittest,shutil
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
import video_ai as v
import ludo_ai as a
import local_generator as lg

class Pipeline(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'),'Necesita Node')
    def test_text_to_studio(self):
        data=json.loads(subprocess.check_output(['node','tests/ludo-local.cjs'],cwd=ROOT))
        for n in (6,7,20,24,60):
            result=a.chat(dict(provider='simulated',operation='generate_diagram',catalog=[data['game']],
                students=n,counts=data['counts'],animated=True,choreography=True,presentation=True,prompt='Genera una representación'))
            items=result['proposal']['items']
            self.assertEqual(len(items),n+3)
            self.assertEqual(len(items[-1]['passSequence']),3)
            self.assertEqual(sum(o['kind']=='goal' for o in items),2)
    def test_groups(self):
        for n in range(4,61):
            items,_,_=lg._sides_scene({},n,{})
            self.assertEqual(len({(p['x'],p['y']) for p in items[:n]}),n)
            a.validate_diagram_items(items)
    def test_bad_review(self):
        src=dict(kind='youtube',url='https://www.youtube.com/watch?v=abcdefghijk',start=0,end=20)
        game=dict.fromkeys(v.FIELDS,'Prueba')
        game.update(material='1 pelota, 6 conos',rules='El jugador queda eliminado si recibe un impacto.')
        doc=dict(game=game,plan={},reviewStatus=503,reviewIssue='Sin evidencia',reply='Prueba',
            pedagogical=dict(secuencia=[dict(paso=1,actor='corredor',accion='Corre al campo contrario',certeza='observado'),
            dict(paso=2,actor='lanzador',accion='Lanza la pelota',certeza='observado')]))
        with patch.object(v,'source',return_value=(src,None)),patch('providers.generate',return_value=doc):
            d=v.analyze(dict(students=24),b'test',[])
        self.assertTrue(d['incomplete'])
        self.assertEqual(d['objects'],[])
        self.assertEqual(d['plan']['materials']['ball'],1)
        self.assertEqual(d['plan']['materials']['cone'],6)
        self.assertNotIn('queda eliminado',d['game']['rules'])
    def test_ambiguity(self):
        self.assertFalse(v.partial_inventory('1 pelota o 6 conos',24))
        self.assertEqual(v.partial_inventory('2 conos bajos y 3 balones',24),dict(disc=2,ball=3))

class ContactTimeline(unittest.TestCase):
    def plan(self, actor='participante rojo',timing='10-11 s',note='recogida',returning='Regresa'):
        step=dict(actor='corredor rojo',accion='Recoge un objeto, 10–11 s',nota=note,certeza='observado')
        back=dict(actor='corredor rojo',accion=returning+' esquivando lanzamientos laterales',certeza='observado')
        contact=dict(actor=actor,instante=timing,certeza='observado',manos_antes='vacías',
                     manos_despues='cono bajo',objeto_en_mano='cono bajo')
        return v.contact_plan(dict(contactos=[contact]),dict.fromkeys(v.FIELDS,'Prueba'),
                              dict(secuencia=[step,back]),24,[])
    def test_instant_inside_pickup(self):
        self.assertEqual(self.plan(timing='0:10.5')['movement'],'retrieve')
        self.assertIsNone(self.plan(timing='11 s'))
    def test_empty_handed_return(self):
        for phrase in ('Regresa sin el chino','Vuelve con las manos vacías','Regresa sin material'):
            with self.subTest(phrase=phrase):
                self.assertIsNone(self.plan(returning=phrase))
        self.assertIsNotNone(self.plan(returning='Regresa sin ser golpeado'))
    def test_time_in_action(self):
        self.assertEqual(self.plan()['movement'],'retrieve')
    def test_wrong_actor(self):
        for who in ('lanzador rojo','participante azul'):
            self.assertIsNone(self.plan(actor=who))
    def test_conflicting_time(self):
        self.assertIsNone(self.plan(note='15-16 s'))
        self.assertIsNone(self.plan(timing='11-12 s'))

class VideoGuard(unittest.TestCase):
    def analyze(self,actor,action='Regresa con el chino'):
        src=dict(kind='youtube',url='https://www.youtube.com/watch?v=abcdefghijk',start=0,end=25)
        game=dict.fromkeys(v.FIELDS,'Prueba')
        game.update(organization='Lanzadores laterales',material='4 pelotas y 4 chinos')
        seq=[dict(paso=i,actor=who,accion=what,certeza='observado') for i,(who,what) in enumerate([
            ('lanzador','Lanza la pelota'),('corredor rojo','Recoge un chino'),(actor,action)],1)]
        doc=dict(game=game,plan=v.retrieval_plan(24),pedagogical=dict(secuencia=seq),reply='Prueba')
        issue=v.video_issue(doc,24)
        with patch.object(v,'source',return_value=(src,None)),patch('providers.generate',return_value=doc):
            return issue,v.analyze(dict(students=24),b'test',[])
    def test_split_turn(self):
        for who,what in [('corredor azul','Regresa con el chino'),('corredor rojo','Regresa sin el chino')]:
            issue,d=self.analyze(who,what)
            self.assertTrue(issue)
            self.assertTrue(d['incomplete'])
            self.assertEqual(d['objects'],[])
    def test_valid_turn(self):
        issue,d=self.analyze('corredor rojo')
        self.assertFalse(issue)
        self.assertEqual(d['plan']['movement'],'retrieve')
        self.assertTrue(any(o.get('carryCues') for o in d['objects']))

class IncompleteDraft(unittest.TestCase):
    def test_inventory_does_not_imply_motion(self):
        src=dict(kind='youtube',url='https://www.youtube.com/watch?v=abcdefghijk',start=0,end=20)
        game=dict.fromkeys(v.FIELDS,'Ejemplo')
        game.update(material='4 pelotas y 4 chinos',development='El corredor se desplaza.')
        doc=dict(game=game,plan={},reviewStatus=503,reviewIssue='Incompleto',reply='Prueba')
        with patch.object(v,'source',return_value=(src,None)),patch('providers.generate',return_value=doc):
            d=v.analyze(dict(students=24),b'test',[])
        self.assertTrue(d['incomplete'])
        self.assertEqual(d['plan']['materials']['disc'],4)
        rows=[]
        def save(plan):
            v.commit(dict(d,plan=plan,reviewed=True,incomplete=False),b'test',[],
                     lambda records,insert_only:rows.extend(records))
        with self.assertRaisesRegex(v.AIValidationError,'Vista incompleta'):
            save(d['plan'])
        self.assertEqual(rows,[])
        save(v.retrieval_plan(24,4,4))
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[1]['data']['gameId'],rows[0]['id'])
        self.assertEqual(sum(bool(o.get('carryCues')) for o in rows[1]['data']['objects']),1)

    def test_reuse_keeps_review_status(self):
        src=dict(kind='social',sha='example',sourcePage='example')
        req=dict(students=24,kind='social')
        with patch.object(v,'_RECENT',{}),patch.object(v,'source',return_value=(src,b'abc')),patch.object(
                v,'_proposal',return_value=dict(game={},incomplete=True,warning='Pendiente')) as generator:
            v.analyze(req,b'test',[])
            cached=v.analyze(req,b'test',[])
            self.assertTrue(v.verify(cached['ticket'],b'test')['incomplete'])
            self.assertEqual(generator.call_count,1)

class FireBallReplay(unittest.TestCase):
    def replay(self, steps, plan=None):
        game=dict.fromkeys(v.FIELDS,'Ejemplo')
        game.update(material="2 balones, 3 chinos",organization="Lanzadores laterales",
                    development="El corredor esquiva lanzamientos laterales.")
        seq=[dict(actor=actor,accion=action,nota=note,paso=i,certeza='observado')
             for i,(actor,action,note) in enumerate(steps,1)]
        doc=dict(game=game,plan=plan or {},pedagogical=dict(secuencia=seq),reply='Ejemplo')
        issue=v.video_issue(doc,24)
        if issue:
            doc.update(reviewStatus=503,reviewIssue=issue)
        src=dict(kind='youtube',url='https://www.youtube.com/watch?v=abcdefghijk',start=0,end=25)
        with patch.object(v,'source',return_value=(src,None)),patch('providers.generate',return_value=doc):
            return issue,v.analyze(dict(students=24),b'test',[])

    def test_out_of_order(self):
        issue,d=self.replay([('corredor','Regresa con el chino, 12-15 s','vuelta'),
            ('lanzador','Lanza la pelota','0:04-0:05'),
            ('corredor','Recoge un chino','10–11 s')])
        self.assertFalse(issue)
        self.assertEqual(d['plan']['movement'],'retrieve')
        self.assertEqual(sum(o['kind']=='chino' for o in d['objects']),3)
        self.assertEqual(sum(o['kind']=='balon' for o in d['objects']),2)

    def test_back_before_pickup(self):
        issue,d=self.replay([('corredor','Recoge un chino','12-15 s'),
            ('lanzador','Lanza la pelota','4-5 s'),
            ('corredor','Regresa con el chino','6-8 s')])
        self.assertTrue(issue)
        self.assertTrue(d['incomplete'])

    def test_static_with_inventory(self):
        issue,d=self.replay([('corredor','Corre al campo contrario','2-10 s'),
            ('lanzador','Lanza la pelota','11-13 s')],
            dict(layout='spread',movement='none',materials=dict(ball=2,disc=3)))
        self.assertTrue(issue)
        self.assertTrue(d['incomplete'])
        self.assertEqual(d['objects'],[])
        self.assertTrue(v.verify(d['ticket'],b'test')['incomplete'])

    def test_static_balance(self):
        issue,d=self.replay([('participante','Mantiene el equilibrio y no lanza la pelota','0-8 s')],
            dict(layout='spread',movement='none',materials=dict(ball=2,disc=3)))
        self.assertFalse(issue)
        self.assertFalse(d['incomplete'])
        self.assertTrue(d['objects'])
