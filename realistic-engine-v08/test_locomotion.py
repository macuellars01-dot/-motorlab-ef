import unittest,math,json
from pathlib import Path
from locomotion import *
class LocomotionTests(unittest.TestCase):
 def setUp(self):
  self.dt=1/24
  self.scene=json.loads(Path(__file__).with_name('scene.json').read_text())
  n=self.scene['players']['outer_count'];r=self.scene['players']['radius']-.43
  p=[(r*math.cos(2*math.pi*i/n-math.pi/2),r*math.sin(2*math.pi*i/n-math.pi/2)) for i in range(n)]
  def ball(t):
   for e in self.scene['passes']:
    if t<e['start']:return p[e['from']]
    if t<=e['end']:return mix(p[e['from']],p[e['to']],clamp((t-e['start'])/(e['end']-e['start'])))
   return p[self.scene['passes'][-1]['to']]
  self.paths=linked_path([ball(k*self.dt+.13) for k in range(145)],self.dt,3)
 def test_chain_distance(self):
  for row in self.paths:
   for a,b in zip(row,row[1:]):self.assertTrue(.60<=norm(sub(a[0],b[0]))<=.66)
 def test_reachable_horizontal_stride(self):
  for i in range(3):
   path=[row[i] for row in self.paths];feet=planted_feet(path,self.dt,i)
   for k,(p,a) in enumerate(path):
    for j in range(2):
     hip=add(p,mul(right(a),.08*(1-2*j)))
     self.assertLess(norm(sub(hip,feet[k][j][0])),.37)
 def test_stationary_no_unnecessary_steps(self):
  path=[((0,0),0)]*72;feet=planted_feet(path,self.dt)
  self.assertTrue(all(f==feet[0] for f in feet))
 def test_no_double_swing(self):
  for i in range(3):
   feet=planted_feet([row[i] for row in self.paths],self.dt,i)
   self.assertTrue(all(not(a[2]>.0001 and b[2]>.0001) for a,b in feet))
 def test_foot_anchor_persistent(self):
  feet=planted_feet([row[0] for row in self.paths],self.dt)
  for a,b in zip(feet,feet[1:]):
   for x,y in zip(a,b):
    if x[2]<1e-6 and y[2]<1e-6:self.assertLess(norm(sub(x[0],y[0])),1e-6)
if __name__=='__main__':unittest.main()
