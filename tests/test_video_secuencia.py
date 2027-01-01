import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from pedagogical import limpiar_modelo

class VideoSequence(unittest.TestCase):
    def test_order_and_notes(self):
        rows=limpiar_modelo({'secuencia':[
            {'paso':'2','accion':'Regresa','certeza':'inferido'},
            {'paso':1,'accion':'Recoge el balón','nota':'2–4 s','certeza':'observado'}
        ]})['secuencia']
        self.assertEqual(rows[0]['nota'],'2–4 s')
        self.assertEqual(rows[1]['certeza'],'inferido')
        self.assertNotIn('nota',rows[1])
    def test_missing(self):
        self.assertEqual(limpiar_modelo(None)['secuencia'],[])
        row=limpiar_modelo({'secuencia':[{'paso':'?','accion':'Gira'}]})['secuencia'][0]
        self.assertEqual(row['certeza'],'no_determinable')

if __name__=='__main__':unittest.main()
