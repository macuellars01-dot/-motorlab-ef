"""Blender headless smoke test for every geometry primitive."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from props import *
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
m=material('test',(.3,.7,.5))
kinds=['sphere','cone','disc_cone','torus','curve','cylinder','box','bench','goal','disc','racket']
for i,k in enumerate(kinds):
 created=create(k,k,(i*2,0,.2),m)
 assert created and all(o.type in ('MESH','CURVE') for o in created),k
 print('OK',k,len(created))
try:create('unsupported','test',(0,0,0),m)
except ValueError:print('OK unsupported rejected')
else:raise AssertionError
from inventory import ITEMS
for i,k in enumerate(ITEMS):
 assert create_item(k,k,(0,i*3,0),m),k
print('OK',len(ITEMS),'material presets')
