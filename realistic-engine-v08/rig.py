"""Independent animation sampling, quaternion blending, analytic two-joint IK."""
from mathutils import Vector
import bpy, math
def capture(rig,action,frame):
 act=bpy.data.actions.get(action)
 if act is None:
  act=next((a for a in bpy.data.actions if a.name==action.split('_')[0] or a.name.startswith(action.split('_')[0]+'.') or a.name.startswith(action.split('_')[0]+'_')),None)
 if act is None:raise KeyError(action)
 rig.animation_data.action=act
 bpy.context.scene.frame_set(int(frame),subframe=frame%1)
 return [(b.location.copy(),b.rotation_quaternion.copy(),b.scale.copy()) for b in rig.pose.bones]
def blend(a,b,t):
 return [(x[0].lerp(y[0],t), x[1].slerp(y[1],t),x[2].lerp(y[2],t)) for x,y in zip(a,b)]
def assign(rig,pose):
 for b,(loc,rot,scale) in zip(rig.pose.bones,pose):
  b.location=loc;b.rotation_quaternion=rot;b.scale=scale
def head(rig,n):return rig.matrix_world@rig.pose.bones[n].head
def rotate_world(rig,b,delta):
 # Convert world rotation into pose rotation's parent-rest frame; preserve local scale.
 aq=rig.matrix_world.to_quaternion()
 q=b.matrix.to_quaternion()
 cur=b.rotation_quaternion.copy()
 basis=q@cur.inverted()
 d=aq.inverted()@delta@aq
 b.rotation_quaternion=basis.inverted()@d@basis@cur
 bpy.context.view_layer.update()
def aim(rig,name,old,new):
 if old.length<1e-7 or new.length<1e-7:return
 rotate_world(rig,rig.pose.bones[name],old.normalized().rotation_difference(new.normalized()))
def solve(rig,upper,lower,end,target,bend):
 a=head(rig,upper);b=head(rig,lower);c=head(rig,end)
 L=(b-a).length;M=(c-b).length
 v=target-a
 if min(L,M,v.length)<1e-6:return 1e3
 d=max(abs(L-M)+.0001,min(L+M-.0001,v.length));u=v.normalized()
 x=(L*L-M*M+d*d)/(2*d);y=math.sqrt(max(0,L*L-x*x))
 p=bend-u*bend.dot(u)
 if p.length<1e-6:p=Vector((0,0,1))-u*u.z
 elbow=a+u*x+p.normalized()*y
 aim(rig,upper,b-a,elbow-a)
 b=head(rig,lower);c=head(rig,end)
 aim(rig,lower,c-b,a+u*d-b)
 return (head(rig,end)-target).length
def arm(rig,side,target,grasp,forward=None,axes=None,distal=None,palm=None):
 bend=Vector((0,0,-1))
 if forward is not None:bend=(bend-forward*.32).normalized()
 error=solve(rig,side+'Arm',side+'ForeArm',side+'Hand',target,bend)
 h=rig.pose.bones[side+'Hand']
 if axes is not None and distal is not None:
  from mathutils import Quaternion
  local_axis,local_normal=axes
  q=rig.matrix_world.to_quaternion()@h.matrix.to_quaternion()
  aim(rig,side+'Hand',q@local_axis,distal)
  q=rig.matrix_world.to_quaternion()@h.matrix.to_quaternion()
  v=distal.normalized();normal=q@local_normal
  normal=(normal-v*normal.dot(v)).normalized()
  desired=(palm-v*palm.dot(v)).normalized()
  # Palm plane is unoriented; use the least-twist equivalent normal.
  if normal.dot(desired)<0:desired=-desired
  twist=math.atan2(v.dot(normal.cross(desired)),normal.dot(desired))
  rotate_world(rig,h,Quaternion(v,twist))
 else:
  old=head(rig,side+'Hand')-head(rig,side+'ForeArm')
  aim(rig,side+'Hand',old,grasp-head(rig,side+'Hand'))
 return error
def leg(rig,side,target,forward):
 return solve(rig,side+'UpLeg',side+'Leg',side+'Foot',target,forward)
