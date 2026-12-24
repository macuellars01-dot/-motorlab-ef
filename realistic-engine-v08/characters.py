"""Rig-compatible cast with distinct hair silhouettes and subtle facial morphs.
The base asset is shared; these are not independently sculpted facial rigs.
"""
import math
import numpy as np
from mathutils import Vector
import bpy

CAST = (
    ('Álvaro','short',(.10,.055,.029)),
    ('Lucía','pony',(.22,.105,.041)),
    ('Hugo','short',(.035,.019,.012)),
    ('Sara','bun',(.12,.052,.025)),
    ('Dani','short',(.075,.035,.017)),
    ('Inés','braid',(.048,.025,.013)),
    ('Mateo','short',(.25,.135,.052)),
    ('Nora','sidepony',(.17,.072,.035)),
)

def smooth(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)

def facial_offsets(co):
    x,y,z=co.T
    # Front-only local morphs, with smooth falloff towards the jaw/ears.
    front=smooth((-y-2)/6)
    def g(cx,cz,sx,sz):
        return front*np.exp(-.5*((x-cx)/sx)**2-.5*((z-cz)/sz)**2)
    corners=g(-2.2,141.55,.95,.75)+g(2.2,141.55,.95,.75)
    cheeks=g(-4.3,143.5,1.9,1.3)+g(4.3,143.5,1.9,1.3)
    brows=g(-3.2,149.5,1.7,.75)+g(3.2,149.5,1.7,.75)
    smile=np.zeros_like(co);smile[:,2]=.44*corners+.18*cheeks
    smile[:,0]=np.sign(x)*.14*corners;smile[:,1]=-.10*cheeks
    focus=np.zeros_like(co);focus[:,2]=-.23*brows
    focus[:,0]=-np.sign(x)*.12*brows
    return {'Serenidad':smile,'Concentración':focus}

def hair_mat(name,rgb):
    m=bpy.data.materials.new(name);m.diffuse_color=(*rgb,1);m.use_nodes=True
    bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Roughness'].default_value=.43
    # Fine, directional glints are sculpted into the strand mesh.
    return m

def tube(name,coords,radii,mat,mesh,rig,phase=0):
    """Swept surface in bind coordinates, fully weighted to Head."""
    pts=[Vector(p) for p in coords];rings=32
    vs=[];fs=[]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
        u=d.cross(Vector((1,0,0))).normalized()
        if u.length<.01:u=d.cross(Vector((0,1,0))).normalized()
        v=d.cross(u).normalized()
        for j in range(rings):
            a=2*math.pi*j/rings
            r=radii[i]*(1+.055*math.cos(8*a+.33*i+phase)+.025*math.cos(13*a))
            vs.append(tuple(p+r*(math.cos(a)*u+math.sin(a)*v)))
    for i in range(len(pts)-1):
        for j in range(rings):
            k=i*rings+j; l=i*rings+(j+1)%rings
            fs.append((k,l,l+rings,k+rings))
    fs.append(tuple(reversed(range(rings))))
    fs.append(tuple(range((len(pts)-1)*rings,len(pts)*rings)))
    data=bpy.data.meshes.new(name);data.from_pydata(vs,[],fs);data.update()
    o=bpy.data.objects.new(name,data);bpy.context.scene.collection.objects.link(o)
    o.parent=rig;o.matrix_parent_inverse=mesh.matrix_parent_inverse.copy();o.matrix_basis=mesh.matrix_basis.copy()
    o.data.materials.append(mat)
    for p in data.polygons:p.use_smooth=True
    vg=o.vertex_groups.new(name='Head');vg.add(list(range(len(vs))),1.0,'REPLACE')
    mod=o.modifiers.new('Head attachment','ARMATURE');mod.object=rig
    sub=o.modifiers.new('Hair smooth','SUBSURF');sub.levels=1;sub.render_levels=2
    return o

def create(rigs,meshes):
    for i,(rig,mesh) in enumerate(zip(rigs,meshes)):
        name,style,rgb=CAST[i%len(CAST)]
        rig.name='Alumno · '+name;mesh.name='Modelo · '+name
        rig['character_name']=name;rig['hair_style']=style
        co=np.array([v.co[:] for v in mesh.data.vertices],dtype=np.float32)
        if style!='short':
            # Compress the spiky crown and smooth the side silhouette without changing the face.
            x,y,z=co.T
            w=smooth((z-151)/6);co[:,2]=z-w*np.maximum(z-151,0)*.43
            co[:,0]*=1-.12*w
            mesh.data.vertices.foreach_set('co',co.ravel());mesh.data.update()
            m=hair_mat('Cabello · '+name,rgb)
            if style=='pony':
                tube(name+' · coleta alta',[(0,6,157),(0,11,158),(0,16,155),(0,20,150),(0,21,144),(0,19,138),(1,17,134)], [2,3.8,4.2,3.9,3.2,2,.25],m,mesh,rig)
            elif style=='bun':
                tube(name+' · moño',[(0,7,155),(0,10,158),(0,13,160),(0,16,160),(0,19,158),(0,20,157)],[1.8,4,5.3,5.4,3.5,.25],m,mesh,rig)
            elif style=='braid':
                for strand in range(3):
                    pts=[];rr=[]
                    for j in range(31):
                        t=j/30;a=2*math.pi*(2.5*t+strand/3);r=1.65*(1-.65*t)
                        pts.append((r*math.cos(a),9+7*math.sin(math.pi*t/2)+r*math.sin(a),155-24*t))
                        rr.append(max(.18,2.4*(1-.88*t)))
                    tube(name+' · trenza '+str(strand),pts,rr,m,mesh,rig,strand)
            else:
                tube(name+' · coleta lateral',[(3,6,156),(7,10,155),(11,13,151),(14,12,145),(15,10,140),(13,9,136)], [2,3.7,4.1,3.7,2.6,.25],m,mesh,rig)
        mesh.shape_key_add(name='Basis',from_mix=False)
        for key,delta in facial_offsets(co).items():
            sk=mesh.shape_key_add(name=key,from_mix=False)
            sk.data.foreach_set('co',(co+delta).ravel())
def update(meshes,t):
    # Modest expressions only; never alters any motion bone or hand constraint.
    for i,mesh in enumerate(meshes):
        keys=mesh.data.shape_keys.key_blocks
        keys['Serenidad'].value=.17+.16*(.5+.5*math.sin(1.7*t+i*1.3))
        keys['Concentración'].value=(.58 if i>=5 else .29)+.15*math.sin(2.2*t+i)
def keyframe(meshes,frame):
    for mesh in meshes:
        for name in ('Serenidad','Concentración'):
            mesh.data.shape_keys.key_blocks[name].keyframe_insert(data_path='value',frame=frame)
