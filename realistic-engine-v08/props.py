import bpy,math
from mathutils import Vector
def material(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);return m
def finish(o,name,mat):
 o.name=name;o.data.materials.append(mat);return o
def box(name,p,dim,mat):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.scale=dim;return finish(o,name,mat)
def sphere(name,p,r,mat):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=r,location=p);o=bpy.context.object
 for poly in o.data.polygons:poly.use_smooth=True
 return finish(o,name,mat)
def cone(name,p,r,h,mat):
 bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r,radius2=r*.18,depth=h,location=p);return finish(bpy.context.object,name,mat)
def torus(name,p,r,t,mat):
 bpy.ops.mesh.primitive_torus_add(major_segments=40,minor_segments=8,major_radius=r,minor_radius=t,location=p);return finish(bpy.context.object,name,mat)
def bar(name,a,b,r,mat):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=d.length,location=(a+b)/2)
 o=bpy.context.object;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return finish(o,name,mat)
def curve(name,points,r,mat):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r;c.resolution_u=12;s=c.splines.new('POLY');s.points.add(len(points)-1)
 for p,v in zip(s.points,points):p.co=(*v,1)
 o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(mat);return o
def create(kind,name,p,mat,**kw):
 x,y,z=p;r=kw.get('radius',.15);h=kw.get('height',.3)
 if kind=='sphere':return [sphere(name,p,r,mat)]
 if kind in ('cone','disc_cone'):return [cone(name,p,r,h if kind=='cone' else .06,mat)]
 if kind=='torus':return [torus(name,p,r,kw.get('thickness',.018),mat)]
 if kind=='disc':return [bar(name,(x,y,z-.012),(x,y,z+.012),r,mat)]
 if kind=='cylinder':return [bar(name,(x,y,z),(x,y,z+h),r,mat)]
 if kind=='curve':return [curve(name,kw.get('points',[(x,y,z),(x+1,y,z)]),r,mat)]
 if kind=='box':return [box(name,p,kw.get('dimensions',(.5,.3,.2)),mat)]
 if kind=='bench':
  l,w,h=kw.get('dimensions',(1.6,.32,.4));return [box(name,(x,y,z+h-.04),(l,w,.08),mat),box(name+' leg A',(x-l*.39,y,z+(h-.08)/2),(.12,w,h-.08),mat),box(name+' leg B',(x+l*.39,y,z+(h-.08)/2),(.12,w,h-.08),mat)]
 if kind=='goal':
  w,h,_=kw.get('dimensions',(2.,1.3,1.));return [bar(name,(x-w/2,y,z),(x-w/2,y,z+h),.035,mat),bar(name,(x+w/2,y,z),(x+w/2,y,z+h),.035,mat),bar(name,(x-w/2,y,z+h),(x+w/2,y,z+h),.035,mat)]
 if kind=='racket':
  r,l=kw.get('dimensions',(.12,.55));return [torus(name,(x,y,z+l-r),r,.018,mat),bar(name,(x,y,z),(x,y,z+l-2*r),.022,mat)]
 raise ValueError('Material no implementado: '+kind)
def create_item(key,name,p,mat):
 """Build a geometry preset. Pending physics are not simulated by this factory."""
 from inventory import ITEMS
 item=ITEMS[key];s=item.size;k=item.geometry;kw={}
 if k in ('sphere','disc'):kw={'radius':s[0]}
 elif k in ('cone','disc_cone','cylinder'):kw={'radius':s[0],'height':s[1]}
 elif k=='torus':kw={'radius':s[0],'thickness':s[1]}
 elif k=='curve':kw={'radius':s[1],'points':[p,(p[0]+s[0]*.5,p[1]+.12,p[2]),(p[0]+s[0],p[1],p[2])]}
 elif k in ('box','goal','bench','racket'):kw={'dimensions':s}
 return create(k,name,p,mat,**kw)
