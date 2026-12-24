"""Optional physically based gym look. Uses procedural materials and local Blender only."""
import os,math,bpy
from mathutils import Vector
def pbr_material(m):
    if m.use_nodes:return
    m.use_nodes=True
    n=m.node_tree.nodes; l=m.node_tree.links
    bs=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if bs is None:raise RuntimeError('El material no tiene un nodo Principled BSDF')
    base=m.diffuse_color[:3]
    bs.inputs['Base Color'].default_value=(*base,1)
    bs.inputs['Roughness'].default_value=.55
    name=m.name.lower()
    if name.startswith('maple') or name=='bench wood':
        bs.inputs['Roughness'].default_value=.34
        bs.inputs['Coat Weight'].default_value=.24
        bs.inputs['Coat Roughness'].default_value=.28
        # Longitudinal grain in meter coordinates; different board tones remain.
        geo=n.new('ShaderNodeNewGeometry')
        scale=n.new('ShaderNodeVectorMath');scale.operation='MULTIPLY';scale.inputs[1].default_value=(2.3,95,5);l.new(geo.outputs['Position'],scale.inputs[0])
        noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=2.1;noise.inputs['Detail'].default_value=3.0;noise.inputs['Roughness'].default_value=.65;l.new(scale.outputs[0],noise.inputs['Vector'])
        ramp=n.new('ShaderNodeValToRGB')
        low=tuple(c*.66 for c in base);high=tuple(min(1,c*1.04) for c in base)
        ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=(*low,1)
        ramp.color_ramp.elements[1].position=.83;ramp.color_ramp.elements[1].color=(*high,1)
        l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],bs.inputs['Base Color'])
        bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.14;bump.inputs['Distance'].default_value=.0012;l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],bs.inputs['Normal'])
    elif 'wall' in name and 'protection' not in name:
        bs.inputs['Roughness'].default_value=.76
        tex=n.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=170
        bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.18;bump.inputs['Distance'].default_value=.0015;l.new(tex.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],bs.inputs['Normal'])
    elif name=='daylight glass':
        bs.inputs['Emission Color'].default_value=(.72,.86,1.,1)
        bs.inputs['Emission Strength'].default_value=1.8
        bs.inputs['Roughness'].default_value=.21
    elif name=='equipment steel':
        bs.inputs['Metallic'].default_value=.72;bs.inputs['Roughness'].default_value=.26
    elif 'court' in name or 'line' in name:
        bs.inputs['Roughness'].default_value=.48
def area(name,location,target,power,size,color=(1,1,1),shape='DISK',size_y=None):
    data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape=shape;data.size=size;data.color=color
    if size_y is not None:data.size_y=size_y
    o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o);o.location=location;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def realistic(scene,cam):
    for m in bpy.data.materials:pbr_material(m)
    # Rounded equipment edges that catch the light; do not touch the characters.
    for o in list(bpy.data.objects):
        if o.type=='MESH' and any(o.name.startswith(x) for x in ('wall protection','side protection','equipment bench','window frame','backboard','wall bars upright')):
            bpy.context.view_layer.objects.active=o;bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
            bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
            b=o.modifiers.new('Soft manufactured edge','BEVEL');b.width=.018;b.segments=3
            b=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    w=bpy.data.worlds.new('Gym ambient daylight');scene.world=w;w.use_nodes=True
    background=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND')
    background.inputs[0].default_value=(.51,.64,.78,1);background.inputs['Strength'].default_value=.32
    area('Ceiling softbox A',(-2.2,-1.2,5.4),(0,0,0),1000,4.0,(1,.91,.79))
    area('Ceiling softbox B',(3,1.4,5.6),(0,0,0),1250,4.0,(1,.96,.89))
    area('Window soft daylight',(0,4.7,3.8),(0,-1,0),850,6.0,(.72,.85,1),'RECTANGLE',1.25)
    area('Camera side fill',(5,-5,4.2),(0,0,1),550,4.5,(.91,.96,1))
    scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=int(os.getenv('LUDO_SPP','16'));scene.cycles.use_denoising=False;scene.cycles.adaptive_threshold=.035
    scene.cycles.max_bounces=4;scene.cycles.diffuse_bounces=2;scene.cycles.glossy_bounces=2
    scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.85
    cam.location=(6.3,-10.8,5.5);cam.rotation_euler=(Vector((0,.4,1.25))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='PERSP';cam.data.lens=48
