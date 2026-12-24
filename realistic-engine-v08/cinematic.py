"""Optional cinematic art direction, retaining the validated motion and rig.
All material changes are shader-only, no geometry or bone transforms.
"""
import bpy, math, os
from mathutils import Vector
from realistic import realistic, area

def character_material(source,index):
    # The original atlas already has clothing, hair, eyes and skin baked in.
    # Preserve its texture detail and normal mapping; gently vary the skin
    # and hair tones using a luminance-gated warm-colour mask.
    mat=source.copy();mat.name=f'Player portrait {index+1:02d}'
    nodes=mat.node_tree.nodes; links=mat.node_tree.links
    bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    if not bs.inputs['Base Color'].is_linked:return mat
    src=bs.inputs['Base Color'].links[0].from_socket
    def mathnode(op,a,b):
        n=nodes.new('ShaderNodeMath');n.operation=op
        for i,v in enumerate((a,b)):
            if isinstance(v,(int,float)):n.inputs[i].default_value=v
            else:links.new(v,n.inputs[i])
        return n.outputs[0]
    split=nodes.new('ShaderNodeSeparateColor');links.new(src,split.inputs[0])
    r,g,b=split.outputs[:3]
    warm=mathnode('MAXIMUM',0,mathnode('SUBTRACT',r,b))
    mask=mathnode('MINIMUM',1,mathnode('MULTIPLY',warm,3.8))
    # Red shirts are preserved: a blue-vs-green criterion reduces tint there.
    bright=mathnode('MINIMUM',1,mathnode('MULTIPLY',g,5.0))
    skin=mathnode('MULTIPLY',mask,bright)
    factors=[1.0,.90,1.04,.80,.96,.88,1.02,.92]
    factor=factors[index%len(factors)]
    tint=nodes.new('ShaderNodeMixRGB');tint.blend_type='MULTIPLY'
    links.new(skin,tint.inputs[0]);links.new(src,tint.inputs[1]);tint.inputs[2].default_value=(factor,min(1.09,factor*1.025),min(1.10,factor*1.055),1)
    links.new(tint.outputs[0],bs.inputs['Base Color'])
    if os.getenv('LUDO_AVATARS')=='1':
        from avatars import profile
        p=profile(index)
        region=nodes.new('ShaderNodeVertexColor');region.layer_name='AvatarRegions'
        rs=nodes.new('ShaderNodeSeparateColor');links.new(region.outputs['Color'],rs.inputs[0])
        # Region-specific dark warm patches on head are hair; bright warm skin
        # receives a separate colour multiplier. Preserve team shirts.
        hair=mathnode('MULTIPLY',rs.outputs[0],mathnode('MULTIPLY',mask,mathnode('MINIMUM',1,mathnode('MAXIMUM',0,mathnode('MULTIPLY',mathnode('SUBTRACT',.18,g),10)))))
        skinmask=mathnode('MULTIPLY',rs.outputs[1],mathnode('MULTIPLY',mask,mathnode('MINIMUM',1,mathnode('MULTIPLY',g,5))))
        skinmat=nodes.new('ShaderNodeMixRGB');skinmat.blend_type='MULTIPLY';links.new(skinmask,skinmat.inputs[0]);links.new(src,skinmat.inputs[1]);skinmat.inputs[2].default_value=(p[6],p[6]*.98,p[6]*.94,1)
        hairmat=nodes.new('ShaderNodeMixRGB');hairmat.blend_type='MULTIPLY';links.new(hair,hairmat.inputs[0]);links.new(skinmat.outputs[0],hairmat.inputs[1]);hairmat.inputs[2].default_value=(*p[7],1)
        links.new(hairmat.outputs[0],bs.inputs['Base Color'])
    # Matte skin/clothing with soft highlights instead of metallic sheen.
    for link in list(bs.inputs['Metallic'].links):links.remove(link)
    bs.inputs['Metallic'].default_value=0.0
    if bs.inputs['Roughness'].is_linked:
        orig=bs.inputs['Roughness'].links[0].from_socket
        links.new(mathnode('MAXIMUM',orig,.38),bs.inputs['Roughness'])
    bs.inputs['Subsurface Weight'].default_value=.035
    bs.inputs['Subsurface Radius'].default_value=(1,.45,.24)
    bs.inputs['Subsurface Scale'].default_value=.018
    return mat

def cinematic(scene,cam,meshes):
    realistic(scene,cam)
    for i,o in enumerate(meshes):
        source=o.material_slots[0].material
        o.material_slots[0].link='OBJECT';o.material_slots[0].material=character_material(source,i)
        for poly in o.data.polygons:poly.use_smooth=True
    # Warm direct light and cool ambient fill; stronger directional modelling.
    for name,power in [('Ceiling softbox A',600),('Ceiling softbox B',320),('Window soft daylight',680),('Camera side fill',170)]:
        bpy.data.lights[name].energy=power
    area('Sunlit window key',(-3.9,3.9,4.35),(1,-1,.3),1000,2.4,(1,.82,.59),'RECTANGLE',1.8)
    area('Face fill',(2.2,-4.8,2.8),(0,0,1.2),235,3.0,(.78,.88,1))
    background=next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND')
    background.inputs['Strength'].default_value=.23
    scene.view_settings.exposure=-1.05
    scene.view_settings.look='AgX - Medium High Contrast'
    # Wide cinematic camera keeps the whole game visible; detail is opt-in.
    cam.location=(6.15,-11.3,4.9);target=Vector((0,.35,1.10))
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=48
    scene.render.resolution_x=960;scene.render.resolution_y=640
    if os.getenv('LUDO_CINEMATIC_DETAIL')=='1':
        cam.location=(3.4,-5.7,2.75);target=Vector((0,0,1.0))
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=43
        cam.data.dof.use_dof=True;cam.data.dof.focus_distance=(target-cam.location).length
        cam.data.dof.aperture_fstop=5.6
