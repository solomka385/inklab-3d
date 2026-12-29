"""Parametric hair sculpt fitted to the adult MakeHuman head, in metres (Y up)."""
import numpy as np


def _unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-10)


def _project(verts, faces, center, rays):
    # The inverse of a triangle with its vertices measured from the skull's
    # centre gives the ray's homogeneous barycentrics. Use the closest hit.
    f = faces[verts[faces,1].max(axis=1)>1.59]
    # Exclude the dense facial features not touched by any scalp ray.
    box = verts[f]-center
    f = f[(box[:,:,1].max(axis=1)>.020)|(box[:,:,2].min(axis=1)<.034)]
    tri = verts[np.vstack((f[:,[0,1,2]], f[:,[0,2,3]]))]-center
    inv = np.linalg.inv(tri[np.abs(np.linalg.det(tri))>1.e-13])
    rays = rays.reshape(-1,3)
    scale = np.empty(len(rays))
    for k in range(0,len(rays),96):
        dirs = rays[k:k+96]
        p,q,r = [dirs @ inv[:,:,i].T for i in range(3)]
        valid = (p>=-1.e-7)&(q>=-1.e-7)&(r>=-1.e-7)
        scale[k:k+len(dirs)] = np.max(np.where(valid,p+q+r,0.),axis=1)
    return 1/np.maximum(scale,8.35)


def _surface(points, center, loop=False):
    nr,ns=points.shape[:2]
    n = np.arange(nr*ns).reshape(nr,ns)
    v = points.reshape(-1,3)
    m = np.roll(n,-1,axis=1)
    rings = nr if loop else nr-1
    quads=np.stack((n,m,np.roll(m,-1,axis=0),np.roll(n,-1,axis=0)),axis=-1)[:rings]
    if not loop:
        # Collapse the terminal ring down to a single crown vertex.
        quads[quads>=(nr-1)*ns]=(nr-1)*ns
        v=v[:(nr-1)*ns+1]
    quad=quads.reshape(-1,4)
    f=np.vstack((quad[:,[0,1,2]],quad[:,[0,2,3]]))
    f=f[f[:,1]!=f[:,2]]
    p,q,r=v[f].transpose(1,0,2)
    if np.sum((p-center)*np.cross(q-p,r-p))<0:
        f=f[:,::-1]
    return v,f


def hair(gender,verts,faces):
    male=gender=='male'
    center=np.array([0,1.693 if male else 1.686,.018 if male else .004])
    up=_unit(np.array([-.10,.84,-.54] if male else [0.,.70,-.72]))
    right=_unit(np.cross(up,[0.,0.,1.]))
    if right[0]<0:right=-right
    side=np.cross(right,up)
    count=192
    a=np.linspace(0,2*np.pi,count,endpoint=False)
    signed=np.arctan2(np.sin(a),np.cos(a))
    d=abs(np.degrees(signed))
    stops=[0,7,16,24,31,37,44,48,54,63,68,72,76,80,86,96,106,114,120,128,134,144,157,169,180]
    if male:
        y=[743,745,746,745,742,737,727,727,729,716,702,684,678,693,704,708,707,695,678,650,636,630,624,621,620]
    else:
        y=[737,739,739,736,731,725,721,721,718,711,705,692,688,695,700,699,698,692,672,649,629,619,613,611,610]
    h=1+np.interp(d,stops,y)/1000
    h+=.00095*np.sin(10*a+.8)+.00085*np.cos(17*a)
    # Interpolate rays along great circles, drawing the hair from the temples
    # behind the ears and converging toward the crown or the bun.
    radial=1/np.hypot(np.sin(a)/.074,np.cos(a)/.091)
    base=_unit(np.array([np.sin(a)*radial,h-center[1],np.cos(a)*radial]).T)
    start_angle=np.arccos(np.clip(base@up,-1,1))
    start_phi=np.arctan2(base@right,base@side)
    rings=33 if male else 27
    t=np.r_[0,.008,.021,.037,np.linspace(.06,1,rings-4)][:,None]
    front=np.maximum(0,np.cos(a))**2
    wave=np.sin(np.pi*t)
    if male:
        # Asymmetric quiff with a high part on the right, shorter sides.
        swirl=-.08*t+.10*wave+.46*front*np.tanh(3*(.50-signed))*np.sin(2.4*np.pi*t)*np.exp(-2*t)
        swirl+=.075*wave*np.sin(4*a+5*t)
    else:
        swirl=.16*np.sin(2*np.pi*t)+.12*wave*np.cos(2*a+3*t)+.2*t
    phi=start_phi+swirl
    theta=(1-t)*start_angle
    vec=(np.cos(phi)[...,None]*side+np.sin(phi)[...,None]*right)
    rays=np.cos(theta)[...,None]*up+np.sin(theta)[...,None]*vec
    rad = _project(verts,faces,center,rays).reshape(theta.shape)
    # Smooth any coarse polygons or ear details near the scalp.
    for _ in range(3):
        rad=.5*rad+.25*(np.roll(rad,1,axis=1)+np.roll(rad,-1,axis=1))
        rad[1:-1]=.5*rad[1:-1]+.25*(rad[:-2]+rad[2:])
    # Carved channels with secondary, narrower striations.
    phase=(22 if male else 26)*a+1.5*np.sin(3*a)+.5*np.cos(8*a)+.8*np.sin(7*t+6*a)
    channel=(.5+.5*np.cos(phase))**2
    fold=.25*np.sin(phase*2+2*t)+.22*np.sin(phase*3-3*t)
    fade=np.minimum(1,(1-t)*4)
    edge=1-np.exp(-58*t)
    if male:
        lift=.006+.005*t+.004*wave
        pump=(.026*np.exp(-((t-.24)/.28)**2)+.006)*front**.55
        lift=lift+pump*(1+.14*np.sin(5*a+2*t))*fade
        lift-=.010*np.exp(-((signed-.52)/.088)**2)*fade
        relief=(.004+.005*front)*(1-channel+.55*fold)*fade
    else:
        lift=.009+.007*np.sin(2.1*t)+.003*wave*np.cos(5*a+3*t)
        relief=(.0038+.0018*wave)*(1-channel+.43*fold)*fade
    thickness=np.maximum(.003,lift+relief)*edge-.007*np.exp(-130*t)
    # Feather the temples and nape into the scalp below the crown.
    trim=.28+.72*(1-np.exp(-6.5*t**1.25))
    fade_front=np.clip(front*2,0,1)
    thickness*=trim+(1-trim)*fade_front
    points=center+(rad+thickness)[...,None]*rays
    v,f=_surface(points,center)
    if male:return v,f
    # A wrapped chignon whose locks twist together around an oblique axis.
    bun_center=center+up*.146
    u,w=np.meshgrid(np.linspace(0,2*np.pi,80,endpoint=False),np.linspace(0,2*np.pi,30,endpoint=False))
    wind=u+.32*np.sin(w)+.17*np.sin(2*w+u)
    twist=9*wind+1*w+.42*np.sin(2*u)
    r=.026+.002*np.cos(3*u)+.0028*np.sin(twist)+.00045*np.cos(2*twist-1)
    dist=.028+r*np.cos(w)
    ring=np.cos(u)[...,None]*right+np.sin(u)[...,None]*side
    bun=bun_center+dist[...,None]*ring+(1.40*r*np.sin(w))[...,None]*up
    bv,bf=_surface(bun,bun_center,True)
    return np.vstack((v,bv)),np.vstack((f,len(v)+bf))
