"""3D facial details fitted to each character's skin and eye surfaces."""
import numpy as np


def projection(v,faces,x,y):
    # Barycentric intersection of a parallel ray along the Z axis.
    p=v[faces]
    A,B,C=p[:,0],p[:,1],p[:,2]
    bx,by,bz=(B-A).T
    cx,cy,cz=(C-A).T
    det=bx*cy-cx*by
    det=np.where(abs(det)<1e-12,1e12,det)
    result=[]
    for X,Y in zip(x,y):
        u=((X-A[:,0])*cy-(Y-A[:,1])*cx)/det
        w=((Y-A[:,1])*bx-(X-A[:,0])*by)/det
        mask=(u>=0)&(w>=0)&(u+w<=1)&(abs(det)<1)
        if not mask.any():raise RuntimeError('No surface at %r'%((X,Y),))
        result.append((A[:,2]+u*bz+w*cz)[mask].max())
    return np.array(result)


def pair(v,f):
    return np.vstack((v,v*[-1,1,1])),np.vstack((f,f[:,::-1]+len(v)))


def discs(cx,cy,radius,eye,offset):
    n=48
    a=np.arange(n)*np.pi*2/n
    ring=np.linspace(.15,1,5)
    x=cx+radius*np.r_[0,(np.cos(a)[None,:]*ring[:,None]).ravel()]
    y=cy+radius*np.r_[0,(np.sin(a)[None,:]*ring[:,None]).ravel()]
    z=projection(*eye,x,y)+offset
    f=[]
    for j in range(len(ring)):
        for k in range(n):
            i=j*n+k+1
            r=j*n+(k+1)%n+1
            if j:f.extend([(i-n,i,r),(i-n,r,r-n)])
            else:f.append((0,i,r))
    return pair(np.c_[x,y,z],np.array(f))


def detail(male,skin,eye):
    cx,cy=(.0296,1.6895) if male else (.0316,1.6817)
    eye=(eye[0],eye[1][np.all(eye[0][eye[1],0]>0,axis=1)])
    iris=discs(cx,cy,.00615,eye,.00017)
    pupil=discs(cx,cy,.00295,eye,.00038)
    # A tapered brow with a shallow arch and a fine end.
    v,f=skin
    pos=v[f].mean(axis=1)
    f=f[(pos[:,0]>-.01)&(pos[:,0]<.085)&(pos[:,1]>1.665)&(pos[:,1]<1.755)&(pos[:,2]>.01)]
    t=np.linspace(0,1,36)
    x=(.011 if male else .012)+t*(.045 if male else .047)
    y=cy+(.013 if male else .015)+(.004 if male else .006)*np.sin(2.4*t)-(.0045 if male else .005)*t**6
    half=(.00355 if male else .00265)*(.34+.68*(1-np.exp(-35*t)))*(1-.9*t**2)
    cols=np.linspace(-1,1,6)
    xx=np.broadcast_to(x[:,None],(36,6)).ravel()
    yy=(y[:,None]+half[:,None]*cols).ravel()
    zz=projection(v,f,xx,yy)
    zz+=.00049+.0009*(1-np.tile(cols,len(t))**2)
    q=np.arange(len(xx)).reshape(36,6)
    quad=np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:],q[:-1,1:]],axis=-1).reshape(-1,4)
    brow=pair(np.c_[xx,yy,zz],quad)
    return [('iris',*iris,[.067,.037,.021]),('pupil',*pupil,[.005,.004,.004]),('brows',*brow,[.074,.042,.026])]
