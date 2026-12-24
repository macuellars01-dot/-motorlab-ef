"""Reusable planar steering and planted-foot scheduling for linked and solo actors.
Coordinate convention: +x left, -y forward at yaw=0. Distances in meters.
"""
import math
from motion import clamp,smooth,angle_lerp,yaw
def add(a,b):return (a[0]+b[0],a[1]+b[1])
def sub(a,b):return (a[0]-b[0],a[1]-b[1])
def mul(a,k):return (a[0]*k,a[1]*k)
def norm(a):return math.hypot(*a)
def lim(a,m):return mul(a,min(1,m/max(norm(a),1e-8)))
def right(a):return (math.cos(a),math.sin(a))
def forward(a):return (math.sin(a),-math.cos(a))
def mix(a,b,t):return add(a,mul(sub(b,a),t))
def diff(a,b):return math.atan2(math.sin(b-a),math.cos(b-a))
def linked_path(targets,dt,count,spacing=.62):
 """Damped, acceleration-limited chain following a sequence of planar gaze targets."""
 a=yaw(*targets[0]);c=(0.,0.);vel=(0.,0.);turn=0.;out=[]
 for k,target in enumerate(targets):
  t=k*dt;d=sub(target,c);dist=norm(d)
  if dist>.22:
   want=clamp(4.5*diff(a,yaw(*d)),-1.25,1.25)
   turn+=clamp(want-turn,-5*dt,5*dt)
  else:turn*=max(0,1-5*dt)
  a+=turn*dt
  dest=mul(target,min(1,.48/max(norm(target),1e-8)))
  desired=lim(mul(sub(dest,c),4.0),.85)
  vel=add(vel,lim(sub(desired,vel),3.2*dt));c=add(c,mul(vel,dt))
  # Small curved line and differential depth, not three identical root tracks.
  poses=[]
  for i in range(count):
   slot=i-(count-1)/2
   p=add(add(c,mul(right(a),slot*spacing)),mul(forward(a),.045*abs(slot)+.025*math.sin(3*t+i*1.7)))
   ang=a+clamp(diff(a,yaw(*sub(target,p))),-.20,.20)*.50
   poses.append((p,ang))
  out.append(poses)
 return out
def planted_feet(poses,dt,index=0):
 """Create alternating, world-space foot targets. Stance anchors do not slide.
 A swing is launched only when root displacement or rotation requires it.
 """
 signs=(1,-1);feet=[];out=[];active=None;last=-1 if index%2 else 1;cool=0
 def stance(k,side):
  p,a=poses[min(max(0,k),len(poses)-1)]
  return add(add(p,mul(right(a),.125*signs[side])),mul(forward(a),.045*((-1)**(side+index)))),a
 for side in range(2):
  p,a=stance(0,side);feet.append([p,a,0.])
 for k,(p,a) in enumerate(poses):
  if active:
   side,start,dur,p0,a0,p1,a1=active
   u=clamp((k-start)*dt/dur);w=smooth(u)
   feet[side]=[mix(p0,p1,w),angle_lerp(a0,a1,w),.066*math.sin(math.pi*w)]
   if u>=1:
    active=None;last=side;cool=k
  if active is None and k>=cool:
   errors=[]
   for side in range(2):
    target,ang=stance(k,side)
    err=norm(sub(target,feet[side][0]))+.12*abs(diff(feet[side][1],ang))
    errors.append(err)
   side=max(range(2),key=lambda j:errors[j]+(.018 if j!=last else 0))
   threshold=.062+.008*(index%3)
   if errors[side]>threshold:
    dur=.18+.015*(index%3);future=k+round((dur+.12)/dt)
    target,ang=stance(future,side)
    target=add(feet[side][0],lim(sub(target,feet[side][0]),.56))
    active=(side,k,dur,feet[side][0],feet[side][1],target,ang)
  out.append(tuple((p,a,z) for p,a,z in feet))
 return out
