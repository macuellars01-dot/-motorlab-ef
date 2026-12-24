"""Renderer-independent, composable event scheduling. Explicit channel ownership.
This module is a tested building block, not yet connected to the NAS editor.
"""
from dataclasses import dataclass
from math import dist
from motion import smooth,clamp
@dataclass(frozen=True)
class Event:
 actor:str
 action:str
 start:float
 end:float
 channels:tuple
 payload:dict
# Separate physical resources let running and holding an object coexist,
# but prevent two simultaneous claims on the same hand.
CHANNELS={'move':('legs','root'),'turn':('root_yaw',),'look':('head',),
 'jump':('legs','root'),'pose':('pose',),'hold_left':('left_hand',),'hold_right':('right_hand',),
 'hold_both':('left_hand','right_hand'),'kick_right':('right_foot',),'kick_left':('left_foot',),
 'ball_path':('prop_transform',),'attach':('prop_transform',),'wait':()}
class Timeline:
 def __init__(self,entities,duration):
  self.entities=set(entities);self.duration=duration;self.events=[]
 def add(self,actor,action,start,end,payload=None):
  if actor not in self.entities:raise ValueError('unknown actor')
  if action not in CHANNELS:raise ValueError('action not declared')
  if not 0<=start<end<=self.duration:raise ValueError('bad interval')
  channels=CHANNELS[action]
  for e in self.events:
   if actor==e.actor and start<e.end and e.start<end and set(channels)&set(e.channels):raise ValueError('conflicting channel')
  self.events.append(Event(actor,action,start,end,channels,payload or {}));return self.events[-1]
 def active(self,t):return [e for e in self.events if e.start<=t<e.end]
def path_at(points,t):
 """Interpolate a polyline by arc length. Can be used by movement or a rolling object."""
 if len(points)<2:raise ValueError('need two points')
 lengths=[dist(a,b) for a,b in zip(points,points[1:])];travel=clamp(t)*sum(lengths)
 for i,l in enumerate(lengths):
  if travel<=l or i==len(lengths)-1:
   u=0 if l==0 else clamp(travel/l)
   return tuple(a+(b-a)*u for a,b in zip(points[i],points[i+1]))
  travel-=l
 return tuple(points[-1])
