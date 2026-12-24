import json,unittest,copy
from pathlib import Path
from motion import *
from inventory import ITEMS
from timeline import Timeline,path_at
P=Path(__file__).parent
class Tests(unittest.TestCase):
 def setUp(self):self.scene=json.loads((P/'scene.json').read_text())
 def test_valid(self):self.assertTrue(validate(self.scene))
 def test_no_double_hands(self):
  self.scene['links'].append(copy.deepcopy(self.scene['links'][0]))
  with self.assertRaises(AssertionError):validate(self.scene)
 def test_invalid_pass(self):
  self.scene['passes'][1]['from']=3
  with self.assertRaises(AssertionError):validate(self.scene)
 def test_no_overlapping_passes(self):
  self.scene['passes'][1]['start']=1.0
  with self.assertRaises(AssertionError):validate(self.scene)
 def test_interpolation(self):
  self.assertEqual(smooth(0),0);self.assertEqual(smooth(1),1)
  self.assertAlmostEqual(angle_lerp(math.radians(179),math.radians(-179),.5),math.pi)
 def test_channel_composition(self):
  q=Timeline(['p1'],4);q.add('p1','move',0,2);q.add('p1','hold_left',0,2)
  self.assertEqual(len(q.active(1)),2)
  with self.assertRaises(ValueError):q.add('p1','hold_both',1,3)
 def test_path(self):
  self.assertEqual(path_at([(0,0),(2,0),(2,2)],.75),(2.,1.))
 def test_inventory(self):
  self.assertGreaterEqual(len(ITEMS),35)
  self.assertTrue(all(x.size and x.sockets and x.geometry for x in ITEMS.values()))
if __name__=='__main__':unittest.main()
