import os,sys,math,json
from pathlib import Path
P=Path(__file__).parent;sys.path.insert(0,str(P))
import bpy,numpy as np
from mathutils import Vector
from motion import *
from rig import *
from props import *
from locomotion import linked_path, planted_feet
from mathutils import Quaternion
cfg=json.load(open(os.environ.get('LUDO_SCENE',P/'scene.json')));validate(cfg)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(P/'assets/teen-rigged.glb'))
s=bpy.context.scene
rig=next(o for o in bpy.data.objects if o.type=='ARMATURE')
mesh=next(o for o in bpy.data.objects if o.type=='MESH' and o.parent==rig)
for n in rig.animation_data.nla_tracks:n.mute=True
idle=capture(rig,'walk_Armature',0)
def reference_hands():
 out={}
 ev=mesh.evaluated_get(bpy.context.evaluated_depsgraph_get());g=ev.to_mesh()
 for side in ('Left','Right'):
  name=side+'Hand';idx=mesh.vertex_groups[name].index
  pts=np.array([list(ev.matrix_world@g.vertices[v.index].co) for v in mesh.data.vertices if any(q.group==idx and q.weight>.7 for q in v.groups)])
  wrist=np.array(head(rig,name));diff=pts-wrist;dist=np.linalg.norm(diff,axis=1)
  axis=Vector(diff[dist>np.percentile(dist,75)].mean(axis=0)).normalized()
  normal=Vector(np.linalg.svd(pts-pts.mean(axis=0),full_matrices=False)[2][-1]);normal=(normal-axis*normal.dot(axis)).normalized()
  q=(rig.matrix_world.to_quaternion()@rig.pose.bones[name].matrix.to_quaternion()).inverted()
  out[side]=(q@axis,q@normal)
 ev.to_mesh_clear();return out
HAND_AXES=reference_hands()
N=48
walk=[capture(rig,'walk_Armature',24*i/N) for i in range(N+1)]
run=[capture(rig,'run_Armature',15*i/N) for i in range(N+1)]
rig.animation_data_clear()
# Preserve weights and UVs while reducing mesh size for multiple characters.
bpy.context.view_layer.objects.active=mesh;mesh.select_set(True)
dec=mesh.modifiers.new('Game mesh','DECIMATE');dec.ratio=.50 if os.getenv('LUDO_CINEMATIC')=='1' else .18
bpy.ops.object.modifier_move_up(modifier=dec.name);bpy.ops.object.modifier_apply(modifier=dec.name)
print('VERTICES',len(mesh.data.vertices),flush=True)
red=mesh.data.materials[0].copy()
for node in red.node_tree.nodes:
 if node.type=='TEX_IMAGE' and node.image and 'basecolor' in node.image.name.lower():
  img=node.image.copy();img.name='Shirt terracotta';arr=np.empty(len(img.pixels),dtype=np.float32);img.pixels.foreach_get(arr);a=arr.reshape((-1,4));r,g,b=a[:,0].copy(),a[:,1].copy(),a[:,2].copy()
  mask=np.clip((b-r-.025)*9,0,1)*np.clip((b-g+.015)*13,0,1)
  a[:,0]=r*(1-mask)+np.clip(b*1.12+.05,0,1)*mask;a[:,1]=g*(1-mask)+r*.73*mask;a[:,2]=b*(1-mask)+r*.61*mask
  img.pixels.foreach_set(arr);img.update();node.image=img;red.node_tree.nodes.active=node
n=cfg['players']['outer_count'];nd=cfg['players']['defenders'];R=cfg['players']['radius']
rigs=[rig];meshes=[mesh]
for i in range(1,n+nd):
 a=rig.copy();a.data=rig.data.copy();s.collection.objects.link(a);o=mesh.copy();s.collection.objects.link(o);o.parent=a;o.matrix_parent_inverse=mesh.matrix_parent_inverse.copy()
 for m in o.modifiers:
  if m.type=='ARMATURE':m.object=a
 if i>=n:o.material_slots[0].link='OBJECT';o.material_slots[0].material=red
 rigs.append(a);meshes.append(o)
for a in rigs:a.rotation_mode='XYZ'
cast=os.getenv('LUDO_CAST')=='1'
varied=cast or os.getenv('LUDO_AVATARS')=='1'
if varied:
 from avatars import apply
 apply(rigs,meshes)
if cast:
 from characters import create,update as update_cast,keyframe as cast_keyframe
 create(rigs,meshes)
def height_scale(a):return float(a.get('height_scale',1.0))
from gym import gym
gym(cfg['court']['radius'])
white=material('ball white',(.92,.9,.8));dark=material('ball panels',(.09,.13,.16))
pos=[Vector((R*math.cos(2*math.pi*i/n-math.pi/2),R*math.sin(2*math.pi*i/n-math.pi/2),0)) for i in range(n)]
anchors=[p-p.normalized()*.43 for p in pos]
ball=sphere('football',(0,0,.105),.105,white)
# Contrasting geometric panels on ball, child objects move together.
for v in [Vector((0,0,1)),Vector((1,0,0)),Vector((-1,0,0)),Vector((0,1,0)),Vector((0,-1,0))]:
 o=sphere('football panel',v*.091,.035,dark);o.parent=ball;o.location=v*.091
passes=cfg['passes']
def ballstate(t):
 for j,p in enumerate(passes):
  if t<p['start']:return anchors[p['from']].copy(),None
  if t<=p['end']:
   f=clamp((t-p['start'])/(p['end']-p['start']));return anchors[p['from']].lerp(anchors[p['to']],f),p
 return anchors[passes[-1]['to']].copy(),None
# Shared, acceleration-limited formation and independent stance anchors.
fps=cfg['fps'];dt=1/fps;T=cfg['duration'];steps=int(T*fps)+1
paths=linked_path([tuple(ballstate(k*dt+.13)[0])[:2] for k in range(steps)],dt,nd)
tracks=[[row[i] for row in paths] for i in range(nd)]
gaits=[planted_feet(track,dt,i) for i,track in enumerate(tracks)]
def form(t,i):
 k=min(steps-1,max(0,round(t*fps)))
 p,a=tracks[i][k];return Vector((*p,0)),a,Vector((math.cos(a),math.sin(a),0))
def velocity(t,i):
 p0,_,_=form(t-dt,i);p1,_,_=form(t+dt,i)
 return (p1-p0)/(2*dt)
def foot_level(a,side,ang):
 # Retain sole orientation from the bind pose, not the shin rotation.
 bone=a.pose.bones[side+'Foot']
 q=(a.matrix_world.to_quaternion()@bone.matrix.to_quaternion())
 desired=Quaternion((0,0,1),ang-a.rotation_euler.z)@a.matrix_world.to_quaternion()@bone.bone.matrix_local.to_quaternion()
 rotate_world(a,bone,desired@q.inverted())
def sample_cycle(clip,phase):
 v=(phase%1)*N;j=int(v);return blend(clip[j],clip[j+1],v-j)
def move_actor(a,p,ang,pose,drop=0):
 a.location=(p.x,p.y,-drop*height_scale(a));a.rotation_euler=(0,0,ang);assign(a,pose)
def render_tick(t):
 b,active=ballstate(t)
 ball.location=(b.x,b.y,.105)
 from mathutils import Quaternion
 ball.rotation_mode='QUATERNION'
 rolling=Quaternion()
 for event in passes:
  f=clamp((t-event['start'])/(event['end']-event['start']))
  d=anchors[event['to']]-anchors[event['from']]
  axis=Vector((-d.y,d.x,0)).normalized()
  rolling=Quaternion(axis,d.length*f/.105)@rolling
 ball.rotation_quaternion=rolling
 # Set poses for all players, then solve joint constraints, with geometry hidden from update until final.
 for o in meshes:
  for m in o.modifiers:
   if m.type=='ARMATURE':m.show_viewport=False
 for i in range(n):
  a=rigs[i];p=pos[i];look=-p.normalized()
  # Anticipate ball release, move torso towards the recipient.
  current=None
  for event in passes:
   if event['from']==i and event['start']-.38<=t<=event['start']+.36:current=event;break
  if current:
   dest=(anchors[current['to']]-p).normalized()
   w=smooth((t-(current['start']-.38))/.30)*(1-smooth((t-current['start']-.12)/.24))
   look=look.lerp(dest,w).normalized()
  move_actor(a,p,yaw(look.x,look.y),idle,drop=.015)
 for i in range(nd):
  p,ang,_=form(t,i)
  vel=velocity(t,i);speed=vel.length
  move_actor(rigs[n+i],p,ang,idle,drop=.055+.035*min(1,speed)+.009*math.sin(5.5*t+i*2)+(.035 if varied else 0))
  bpy.context.view_layer.update()
  # Upper body follows momentum with modest lean; eyes turn independently toward the ball.
  a=rigs[n+i]
  up=Vector((0,0,1));lean=(up+vel*.095).normalized()
  rotate_world(a,a.pose.bones['Spine02'],up.rotation_difference(lean))
  gaze=b-head(a,'Head');gaze.z=-.42
  f=Vector((math.sin(ang),-math.cos(ang),0))
  gaze.normalize()
  dy=math.atan2(f.cross(gaze).z,f.dot(gaze))
  dy=clamp(dy,-.60,.60)
  rotate_world(a,a.pose.bones['Head'],Quaternion((0,0,1),dy*.8))
  side=Vector((math.cos(ang),math.sin(ang),0))
  rotate_world(a,a.pose.bones['Head'],Quaternion(side,.10+.07*min(1,speed)))
 bpy.context.view_layer.update()
 # Feet: outside players remain in support stance; passing foot reaches ball at release.
 for i in range(n):
  a=rigs[i];p=pos[i];f=Vector((math.sin(a.rotation_euler.z),-math.cos(a.rotation_euler.z),0));r=Vector((math.cos(a.rotation_euler.z),math.sin(a.rotation_euler.z),0))
  event=next((e for e in passes if e['from']==i and e['start']-.27<=t<=e['start']+.28),None)
  # stable support feet with a short real kick through the ball
  for side,sign in [('Left',1),('Right',-1)]:
   target=p+r*.115*sign+f*.045;target.z=.17*height_scale(a)
   if event and side=='Right':
    u=(t-event['start'])/.27
    w=smooth(1-abs(u));direction=(anchors[event['to']]-anchors[i]).normalized()
    contact=anchors[i]-direction*.14;contact.z=.17*height_scale(a)
    target=target.lerp(contact,w);target.z+=.055*math.sin(math.pi*w)
   leg(a,side,target,f)
 # Independent stance phases: feet are anchored in the gym until swing.
 k=min(steps-1,max(0,round(t*fps)));foot_error=[]
 for i in range(nd):
  a=rigs[n+i];p,ang,r=form(t,i);f=Vector((math.sin(ang),-math.cos(ang),0))
  for j,side in enumerate(('Left','Right')):
   xy,foot_yaw,lift=gaits[i][k][j]
   target=Vector((*xy,.152*height_scale(a)+lift))
   foot_error.append(leg(a,side,target,f))
   foot_level(a,side,foot_yaw)
 print('FOOT_ERROR',round(max(foot_error,default=0),4),flush=True)
 # Free arms counterbalance the stepping leg instead of inheriting a frozen pose.
 linked={(int(l[key][1:]),l[hand]) for l in cfg['links'] for key,hand in [('a','hand_a'),('b','hand_b')]}
 for i in range(nd):
  a=rigs[n+i];p,ang,r=form(t,i);f=Vector((math.sin(ang),-math.cos(ang),0))
  balance=(gaits[i][k][0][2]-gaits[i][k][1][2])*.9
  for side,sign in [('Left',1),('Right',-1)]:
   if (i,side) in linked:continue
   shoulder=head(a,side+'Arm')
   target=shoulder+r*sign*.07+f*(.055-sign*balance)+Vector((0,0,-.415))
   arm(a,side,target,target+Vector((0,0,-.1)),f)
 # Shared hand positions, calculated from the actual armature shoulders.
 errors=[]
 for link in cfg['links']:
  ia=int(link['a'][1:]);ib=int(link['b'][1:]);a=rigs[n+ia];bb=rigs[n+ib]
  pa=head(a,link['hand_a']+'Arm');pb=head(bb,link['hand_b']+'Arm')
  grasp=(pa+pb)/2
  f=(Vector((math.sin(a.rotation_euler.z),-math.cos(a.rotation_euler.z),0))+Vector((math.sin(bb.rotation_euler.z),-math.cos(bb.rotation_euler.z),0))).normalized()
  # Low, relaxed shared grip, rather than a straight horizontal arm.
  grasp+=f*(.078+.023*math.sin(2.8*t+ia*1.75))
  grasp.z=(pa.z+pb.z)/2-.47+.022*math.sin(3.2*t+ia*1.7)
  u=pb-pa;u.z=0;u.normalize()
  down=Vector((0,0,-1))
  da=(down+u*.22).normalized();db=(down-u*.22).normalized()
  wa=grasp-u*.018-da*(.103*height_scale(a));wb=grasp+u*.018-db*(.103*height_scale(bb))
  ea=arm(a,link['hand_a'],wa,grasp,f,HAND_AXES[link['hand_a']],da,u)
  eb=arm(bb,link['hand_b'],wb,grasp,f,HAND_AXES[link['hand_b']],db,-u)
  errors.append(max(ea,eb))
 for o in meshes:
  for m in o.modifiers:
   if m.type=='ARMATURE':m.show_viewport=True
 bpy.context.view_layer.update()
 if cast:update_cast(meshes,t)
 return max(errors,default=0)
bpy.ops.object.camera_add(location=(5.4,-9.6,6.6));cam=bpy.context.object
cam.rotation_euler=(Vector((0,.24,.85))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=9.1;s.camera=cam
s.render.engine='BLENDER_WORKBENCH';s.display.shading.color_type='TEXTURE';s.display.shading.light='STUDIO';s.display.shading.studio_light='paint.sl';s.display.shading.show_shadows=True;s.display.shading.show_cavity=False;s.display.render_aa='FXAA'
s.render.resolution_x=864;s.render.resolution_y=576;s.render.resolution_percentage=100;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.image_settings.compression=15;s.render.fps=fps
if os.getenv('LUDO_CINEMATIC')=='1':
 from cinematic import cinematic
 cinematic(s,cam,meshes)
elif os.getenv('LUDO_REALISTIC')=='1':
 from realistic import realistic
 realistic(s,cam)
out=Path(os.getenv('LUDO_OUTPUT_DIR',str(P/'frames')));out.mkdir(exist_ok=True)
samples=os.getenv('LUDO_SAMPLES')
if samples=='bake':
 # Bake the evaluated IK poses and ball motion, not the original walk cycle.
 s.frame_start=1;s.frame_end=steps
 max_hand=0.0
 for j in range(steps):
  s.frame_set(j+1)
  e=render_tick(j/fps);max_hand=max(max_hand,e)
  for a in rigs:
   a.keyframe_insert(data_path='location',frame=j+1)
   a.keyframe_insert(data_path='rotation_euler',frame=j+1)
   for bone in a.pose.bones:
    for attr in ('location','rotation_quaternion','scale'):
     bone.keyframe_insert(data_path=attr,frame=j+1)
  if cast:cast_keyframe(meshes,j+1)
  for attr in ('location','rotation_quaternion'):ball.keyframe_insert(data_path=attr,frame=j+1)
  if j%24==0:print('BAKE',j,'hand_error',round(e,6),flush=True)
 for a in [*rigs,ball]:
  for fc in a.animation_data.action.fcurves:
   for kp in fc.keyframe_points:kp.interpolation='LINEAR'
 s.frame_set(32)
 # Camera view on opening and portable textures.
 for screen in bpy.data.screens:
  for ar in screen.areas:
   if ar.type=='VIEW_3D':
    ar.spaces.active.region_3d.view_perspective='CAMERA'
    ar.spaces.active.shading.type='SOLID'
    ar.spaces.active.shading.color_type='TEXTURE'
 bpy.ops.file.pack_all()
 path=str(out/('LUDOMUNDO-Rondo-animado-v0.8.blend' if cast else 'LUDOMUNDO-Rondo-animado-v0.7.blend'))
 bpy.ops.wm.save_as_mainfile(filepath=path,compress=True)
 print('BAKE_DONE',steps,'MAX_HAND',max_hand,flush=True)
elif samples=='audit':
 for t in np.linspace(0,T,17):
  e=render_tick(float(t));print('AUDIT',round(t,3),'hand_error',round(e,6),flush=True)
 sys.exit(0)
elif samples:
 if samples=='portrait':
  cam.location=(2.7,-4.8,2.05);target=Vector((0,0,1.23));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=72
 if samples=='close':
  cam.location=(3.1,-5.7,3.8);cam.rotation_euler=(Vector((0,0,.82))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=3.35
 for j,t in enumerate([1.3] if samples in ('one','portrait') else [0,.9,1.3,2.1,3.55]):
  e=render_tick(t);s.render.filepath=str(out/f'sample{j}.png');bpy.ops.render.render(write_still=True);print('SAMPLE',t,'hand_error',e,flush=True)
else:
 for j in range(min(steps,int(float(os.getenv('LUDO_RENDER_SECONDS','999'))*fps)+1)):
  e=render_tick(j/fps);s.render.filepath=str(out/f'{j:04d}.png');bpy.ops.render.render(write_still=True);print('FRAME',j,'hand_error',round(e,4),flush=True)
