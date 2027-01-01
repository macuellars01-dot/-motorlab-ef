import sys
import unittest
from pathlib import Path
from unittest.mock import patch, Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import video_ai as v


class Lateral(unittest.TestCase):
    def proposal(self, certainty="observado", students=24, materials=None):
        game=dict.fromkeys(v.FIELDS,"Prueba")
        game.update(organization="Corredores en fila india. Al fondo se sitúan 4 conos. Lanzadores en los laterales.",
                    material="Pelotas blandas, conos de señalización.",
                    development="El corredor sale. Si es alcanzado por la pelota, queda eliminado o suma un punto en contra [observado 01:14].",
                    rules="No determinable a partir del vídeo la puntuación exacta.")
        seq=[dict(accion="Toca o rodea los conos y emprende el regreso", nota="00:09-00:11", certeza="observado"),
             dict(accion="Lanza la pelota hacia el corredor en movimiento", nota="00:07-00:11", certeza=certainty)]
        result=dict(game=game, pedagogical=dict(secuencia=seq), plan=dict(materials=materials or {}))
        source=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=12)
        with patch.object(v,"source",return_value=(source,None)),patch("providers.generate",return_value=result):
            return v.analyze(dict(students=students),b"test",[])

    def test_turn(self):
        r=self.proposal()
        self.assertEqual(r["plan"]["movement"],"dodge")
        self.assertEqual(r["pedagogical"]["secuencia"][0]["nota"],"00:07-00:11")
        self.assertNotIn("eliminado",r["game"]["development"])
        objs=r["objects"]
        self.assertEqual(sum(o["kind"]=="alumno" for o in objs),24)
        self.assertEqual(sum(o["kind"]=="cono" for o in objs),4)
        self.assertEqual(sum(o["kind"]=="balon" and bool(o["path"]) for o in objs),4)
        self.assertEqual(objs[0]["path"][-1]["x"],objs[0]["x"])
        rows=[]
        saved=v.commit(dict(r,reviewed=True),b"test",[],lambda rs,insert_only: rows.extend(rs))
        self.assertTrue(saved["narratedTemplate"])
        self.assertEqual(rows[1]["data"]["objects"],objs)

    def test_uncertain(self):
        r=self.proposal("inferido")
        self.assertEqual(r["plan"]["movement"],"none")
        sync=Mock()
        with self.assertRaisesRegex(v.AIValidationError,"inmóvil"):
            v.commit(dict(r,reviewed=True),b"test",[],sync)
        sync.assert_not_called()

    def test_inventory(self):
        self.assertEqual(self.proposal(materials={"ball":3})["plan"]["materials"]["ball"],3)
        self.assertNotEqual(self.proposal(materials={"hoop":2})["plan"]["movement"],"dodge")

    def test_bounds(self):
        for n in range(3,61):
            objs=self.proposal(students=n)["objects"]
            self.assertEqual(len(objs),n+4+min(4,n//2))
            self.assertEqual(len({(o["x"],o["y"]) for o in objs}),len(objs))
            for o in objs:
                self.assertTrue(20<o["x"]<780 and 20<o["y"]<460)
                self.assertTrue(0<=o.get("start",0)<o.get("end",100)<=100)


class TimedInstructions(unittest.TestCase):
    def test_side_throws_in_development(self):
        game=dict(organization="Lanzadores alineados en las bandas laterales del campo. Corredores en fila detrás de la línea de salida en un extremo.",
                  material="Pelotas de foam o goma blanda, 4 conos altos",
                  development="2. Los lanzadores tiran pelotas intentando tocar al corredor en movimiento [observado, 0:03-0:09].\n3. El corredor llega al fondo, rodea los conos y regresa a la meta esquivando de nuevo [observado, 0:10-0:16].")
        def detect():
            return v.lateral_plan(game, dict(secuencia=[]), {}, 24, [])
        plan=detect()
        self.assertEqual(plan['movement'], 'dodge')
        self.assertEqual(plan['materials']['cone'], 4)
        self.assertTrue(any(o['kind']=='balon' and o['path'] for o in v.scene(plan,24)))
        game['development']=game['development'].replace('observado','inferido',1)
        self.assertIsNone(detect())

class MotionDetails(unittest.TestCase):
    def test_details(self):
        def simulate(args,timeout):
            for i in (1,2):
                Path(args[-1] % i).write_bytes(b"jpeg")
        with patch.object(v,"duration",return_value=24), patch.object(v,"ffmpeg",side_effect=simulate):
            parts=v.motion_details(b"video")
            self.assertEqual(len(parts),4)
            self.assertIn("6 s",parts[2]["text"])
            self.assertEqual(parts[1]["inlineData"]["mimeType"],"image/jpeg")

    def test_optional(self):
        with patch.object(v,"ffmpeg",side_effect=v.AIValidationError("error")):
            self.assertEqual(v.motion_details(b"video"),[])
            self.assertEqual(v.motion_details(None),[])
if __name__=='__main__': unittest.main()
