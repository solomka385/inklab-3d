from pathlib import Path
import numpy as np
root=Path(__file__).parent
def shape(gender):
    objs={}
    verts=[]
    for line in (root/'base.obj').open():
        if line.startswith('v '): verts.append([float(c) for c in line.split()[1:]])
        if line.startswith('g '): g=line.split()[1];objs.setdefault(g,[])
        if line.startswith('f '): objs[g].append([int(f.split('/')[0])-1 for f in line.split()[1:]])
    verts=np.array(verts)
    objs={k:np.array(f) for k,f in objs.items()}
    for key,amount in [("caucasian-"+gender+"-young",0.83),("african-"+gender+"-young",0.17),("universal-"+gender+"-young-maxmuscle-averageweight",.93 if gender=='male' else .47)]:
        d=np.loadtxt(root/(key+'.target'))
        verts[d[:,0].astype(int)]+=amount*d[:,1:]
    body=verts[objs['body'].ravel()]
    verts[:,1]-=body[:,1].min()
    verts*=1.8/np.ptp(body[:,1])
    waist=verts[(verts[:,1]>1.05)&(verts[:,1]<1.15)&(abs(verts[:,0])<.14),2]
    verts[:,2]-=(waist.min()+waist.max())/2
    return verts,objs
