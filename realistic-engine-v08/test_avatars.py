import unittest
import numpy as np
from avatars import PROFILES,morph,profile
class AvatarTests(unittest.TestCase):
 def test_eight_distinct(self):
  self.assertEqual(len(set(PROFILES)),8)
 def test_foot_hand_unchanged(self):
  co=np.array([[16,4,0],[16,0,14],[43,2,94],[-51,0,105]],float)
  for p in PROFILES:np.testing.assert_allclose(morph(co,p),co)
 def test_bounded_displacement(self):
  co=np.array([[x,y,z] for x in range(-50,51,5) for y in range(-15,16,5) for z in range(0,166,5) if z<137 or abs(x)<=15],float)
  for p in PROFILES:
   delta=np.linalg.norm(morph(co,p)-co,axis=1)
   self.assertLess(float(delta.max()),5)
 def test_height_bounds(self):
  self.assertTrue(all(.94<=profile(i)[0]<=1.06 for i in range(24)))
if __name__=='__main__':unittest.main()
