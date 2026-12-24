"""Reusable indoor physical-education court. Geometry in meters, separate from animation."""
import bpy,math,random
from props import box,material,bar,torus
from mathutils import Vector
def gym(radius=3.05):
    rng=random.Random(23)
    # A single mesh for staggered timber planks, individually toned.
    wood=[material('maple %02d'%i,(.72+i*.012,.47+i*.011,.27+i*.008)) for i in range(10)]
    floor=material('seams',(.45,.30,.18))
    box('court subfloor',(0,0,-.045),(18,18,.09),floor)
    verts=[];faces=[];indices=[]
    for row in range(100):
        y=-9+row*.18
        x=-9-((row%4)*.43)
        while x<9:
            x0=max(x,-9);x1=min(x+1.72,9)
            if x1>x0:
                n=len(verts);verts += [(x0+.003,y+.002,.001),(x1-.003,y+.002,.001),(x1-.003,y+.178,.001),(x0+.003,y+.178,.001)]
                faces.append((n,n+1,n+2,n+3));indices.append(rng.choices(range(10),[1,2,3,4,5,5,4,3,2,1])[0])
            x+=1.72
    m=bpy.data.meshes.new('staggered maple boards');m.from_pydata(verts,[],faces);m.update()
    o=bpy.data.objects.new('Maple sports floor',m);bpy.context.collection.objects.link(o)
    for mat in wood:m.materials.append(mat)
    for face,idx in zip(m.polygons,indices):face.material_index=idx
    # Subtle sport markings outside the play circle, with center circle kept legible.
    blue=material('court blue',(.09,.26,.38));white=material('court ivory',(.93,.92,.82));navy=material('protective wall pads',(.07,.20,.27))
    line=material('white court lines',(.93,.94,.88))
    def stripe(a,b,width=.045,mat=blue):
        v=Vector(b)-Vector(a);c=(Vector(a)+Vector(b))*.5
        o=box('court marking',(c.x,c.y,.004),(v.length,width,.004),mat);o.rotation_euler.z=math.atan2(v.y,v.x)
    for a,b in [((-3.9,-3.9),(3.9,-3.9)),((3.9,-3.9),(3.9,3.9)),((3.9,3.9),(-3.9,3.9)),((-3.9,3.9),(-3.9,-3.9))]:stripe(a,b)
    # Walls behind the play area, open on camera side (cutaway gym).
    plaster=material('warm ivory wall',(.78,.79,.74));frame=material('window frames',(.24,.30,.31));glass=material('daylight glass',(.55,.78,.85))
    trim=material('wall trim',(.18,.25,.29));metal=material('equipment steel',(.72,.74,.72));orange=material('basket rim',(.82,.28,.08));seat=material('bench wood',(.53,.32,.16))
    # Place rear elevation and left side just outside court, leaving 1m circulation.
    Y=5.1;X=-5.0
    box('rear wall',(0,Y,2.4),(12,.2,4.8),plaster)
    box('left wall',(X,.0,2.4),(.2,10.4,4.8),plaster)
    box('rear baseboard',(0,Y-.13,.12),(12,.06,.24),trim)
    box('left baseboard',(X+.13,0,.12),(.06,10.4,.24),trim)
    for i in range(12):
        box('wall protection',(-5.5+i,Y-.18,.66),(.975,.12,1.08),navy)
    for i in range(10):
        box('side protection',(X+.17,-4.5+i,.66),(.12,.975,1.08),navy)
    for x in (-3.75,-1.25,1.25,3.75):
        box('window frame',(x,Y-.13,3.55),(2.05,.08,1.34),frame)
        box('window daylight',(x,Y-.185,3.55),(1.91,.025,1.20),glass)
        box('window mullion',(x,Y-.212,3.55),(.055,.04,1.23),frame)
        box('window rail',(x,Y-.212,3.55),(1.96,.04,.055),frame)
    # Wall bars and bench beyond boundary, not in play area.
    for x in (-3.7,-2.7):
        box('wall bars upright',(x,Y-.33,1.60),(.095,.12,2.4),seat)
    for z in [0.55+i*.19 for i in range(12)]:
        bar('wall bars rung',(-3.7,Y-.42,z),(-2.7,Y-.42,z),.027,seat)
    box('equipment bench',(2.7,Y-.52,.46),(2.5,.38,.085),seat)
    for x in (1.7,3.7):box('bench leg',(x,Y-.52,.22),(.07,.28,.44),metal)
    # Rear regulation-height basketball board, outside the active rondo.
    box('backboard',(0,Y-.42,3.25),(1.73,.09,1.0),white)
    for x in (-.60,.60):bar('backboard brace',(x,Y-.09,3.5),(x,Y-.42,3.5),.035,metal)
    torus('basket rim',(0,Y-.78,3.05),.225,.018,orange)
    for i in range(12):
        a=2*math.pi*i/12;b=a+.43
        bar('net cord',(.225*math.cos(a),Y-.78+.225*math.sin(a),3.045),(.13*math.cos(b),Y-.78+.13*math.sin(b),2.72),.007,white)
    # Rondo line remains circular and unobstructed.
    torus('rondo court circle',(0,0,.014),radius,.018,line)
