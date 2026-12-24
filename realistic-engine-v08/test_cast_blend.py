"""Run against the baked .blend in Blender: blender -b file.blend -P test_cast_blend.py"""
import bpy
import math
s=bpy.context.scene
rigs=[o for o in s.objects if o.type=='ARMATURE' and 'character_name' in o]
assert len(rigs)==8, len(rigs)
assert len({r['character_name'] for r in rigs})==8
assert len({r['hair_style'] for r in rigs})==5
assert s.frame_end-s.frame_start+1==145
for r in rigs:
    m=next(o for o in r.children if o.type=='MESH' and o.name.startswith('Modelo'))
    k=m.data.shape_keys
    assert k and len(k.key_blocks)==3
    assert k.animation_data.action
    assert r.animation_data.action
    if r['hair_style']!='short':
        hair=[o for o in r.children if o.type=='MESH' and o!=m]
        assert hair
        for h in hair:
            assert h.vertex_groups.get('Head')
            assert any(q.type=='ARMATURE' and q.object==r for q in h.modifiers)
s.frame_set(1)
first=[r.location.copy() for r in rigs]
s.frame_set(100)
assert any((r.location-p).length>.01 for r,p in zip(rigs,first))
print('CAST_OK 8 identities; 5 hair styles; 8 facial shape key actions; 145 frames; movement verified')
