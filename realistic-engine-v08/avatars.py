"""Rig-compatible variations derived from the existing character.
Profiles in metres relative to the 1.65-m reference; no new facial rig.
Morphs affect torso and head only, feet and hands retain original shape.
"""
import numpy as np
# scale, torso width, face width, chin length, crown volume, hair sweep, skin multiplier, hair multiplier
PROFILES = [
 (1.045,.94,.96,1.05,.82,-.10,.88,(.48,.42,.39)),
 (.955,1.07,1.09,.94,1.19,.13,1.05,(1.28,1.16,.85)),
 (1.025,1.02,1.03,1.04,.94,-.19,.72,(.50,.36,.29)),
 (.975,.96,.93,1.00,1.08,.22,1.07,(1.20,.85,.67)),
 (1.015,1.09,1.04,.96,1.00,-.05,.93,(.85,.75,.66)),
 (.960,1.08,1.08,.94,.78,.08,.80,(.42,.37,.31)),
 (1.045,.95,.94,1.05,1.15,-.14,1.06,(1.38,1.17,.82)),
 (1.000,1.02,1.01,1.00,.97,.18,.90,(.93,.62,.48)),
]
def smoothstep(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)
def profile(i):return PROFILES[i%len(PROFILES)]
def morph(co,p):
    x,y,z=co.T.copy()
    _,torso,face,chin,crown,sweep,_,_=p
    # torso deformation smoothly ends before arm and leg geometry
    trunk=smoothstep((z-86)/12)*smoothstep((134-z)/15)*smoothstep((25-np.abs(x))/10)
    # upper head and crown are smoothly tapered away from neck.
    hd=smoothstep((z-137)/7)
    hair=smoothstep((z-150)/10)
    jaw=smoothstep((z-137)/3)*smoothstep((151-z)/7)
    x=x*(1+(torso-1)*trunk+(face-1)*hd)+sweep*8*hair
    y=y*(1+(torso-1)*trunk*.70+(face-1)*hd*.45)
    z=z+(crown-1)*hair*np.maximum(z-150,0)+(chin-1)*jaw*(z-147)
    return np.stack((x,y,z),axis=-1)
def apply(rigs,meshes):
    for i,(rig,mesh) in enumerate(zip(rigs,meshes)):
        p=profile(i)
        rig.scale*=p[0]
        mesh.data=mesh.data.copy()
        co=np.empty(len(mesh.data.vertices)*3,dtype=np.float32)
        mesh.data.vertices.foreach_get('co',co)
        co=co.reshape((-1,3))
        # rest-position masks distinguish hair/head and skin-bearing limbs from shirts.
        z=co[:,2];x=co[:,0]
        head_mask=smoothstep((z-136)/7)
        arm_mask=smoothstep((np.abs(x)-22)/8)*smoothstep((z-79)/9)*smoothstep((134-z)/9)
        leg_mask=smoothstep((z-21)/5)*smoothstep((66-z)/12)
        rgba=np.ones((len(co),4),dtype=np.float32)
        rgba[:,0]=head_mask
        rgba[:,1]=np.maximum.reduce([head_mask,arm_mask,leg_mask])
        rgba[:,2]=0
        attr=mesh.data.color_attributes.new(name='AvatarRegions',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',rgba.ravel())
        new=morph(co,p).astype(np.float32)
        mesh.data.vertices.foreach_set('co',new.ravel());mesh.data.update()
        rig['avatar_profile']=i%len(PROFILES);rig['height_scale']=p[0]
        rig['reference_height_m']=round(1.65*p[0],3)
