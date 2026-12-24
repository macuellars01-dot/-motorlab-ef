"""Scene-side reusable motion primitives, independent of Blender."""
import math
def clamp(x,a=0,b=1):return min(b,max(a,x))
def smooth(x):x=clamp(x);return x*x*(3-2*x)
def lerp(a,b,t):return a+(b-a)*t
def angle_lerp(a,b,t):return a+math.atan2(math.sin(b-a),math.cos(b-a))*t
def yaw(dx,dy):return math.atan2(dx,-dy)
def validate(s):
 assert s['schema']=='ludomundo.motion.v1'
 assert 0<s['duration']<=60 and 12<=s['fps']<=60
 n=s['players']['outer_count'];d=s['players']['defenders']
 assert n>=3 and d>=1
 last=0
 for p in s['passes']:
  assert 0<=p['from']<n and 0<=p['to']<n and p['from']!=p['to']
  assert last<=p['start']<p['end']<=s['duration']
  last=p['end']
 for p,q in zip(s['passes'],s['passes'][1:]):assert p['to']==q['from']
 seen=set()
 for l in s['links']:
  for k,h in [('a','hand_a'),('b','hand_b')]:
   assert l[k].startswith('d') and 0<=int(l[k][1:])<d and l[h] in ('Left','Right')
   assert (l[k],l[h]) not in seen;seen.add((l[k],l[h]))
 return True
