from mesh import *
import struct, json, os
from hair import hair
from face import detail
out=root
def triangulate(f):
    if f.shape[1]==3:return f
    return np.vstack((f[:,[0,1,2]],f[:,[2,3,0]]))
def normals(v,f):
    f=triangulate(f)
    n=np.zeros_like(v)
    p=v[f]; ns=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    for i in range(3):np.add.at(n,f[:,i],ns)
    return n/np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-10)
def compact(v,f):
    ids,inv=np.unique(f.ravel(),return_inverse=True)
    return v[ids],inv.reshape(f.shape)
def subdiv(v,f):
    E=np.stack((f,np.roll(f,-1,axis=1)),2).reshape(-1,2)
    edges,inv=np.unique(np.sort(E,1),return_inverse=True,axis=0)
    inv=inv.ravel(); iv=inv.reshape(f.shape)
    mid=v[edges].mean(1)
    count=np.bincount(inv)
    fc=v[f].mean(1)
    ev=np.zeros_like(mid)
    np.add.at(ev,inv,np.repeat(fc,4,0)); ev=mid/2+ev/np.maximum(count,1)[:,None]/2
    ev[count==1]=mid[count==1]
    vf=np.zeros_like(v)
    np.add.at(vf,E[:,0],np.repeat(fc,4,0)+2*mid[inv])
    n=np.maximum(1,np.bincount(E[:,0],minlength=len(v)))[:,None]
    vf=(vf/n+(n-3)*v)/n
    bd=np.unique(edges[count==1]);vf[bd]=v[bd]
    return np.vstack((vf,ev,fc)),np.stack((f,iv+len(v),np.broadcast_to(np.arange(len(f))[:,None],f.shape)+len(v)+len(ev),np.roll(iv,1,axis=1)+len(v)),2).reshape(-1,4)
def glb(gender,parts):
    buff=bytearray()
    doc=dict(asset=dict(version='2.0',generator='InkLab'),scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],materials=[],bufferViews=[],accessors=[])
    def push(x,typ):
        a=len(doc['accessors'])
        target=34963 if typ=='SCALAR' else 34962
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buff),byteLength=x.nbytes,target=target))
        doc['accessors'].append(dict(bufferView=a,componentType=5123 if typ=='SCALAR' else 5126,count=len(x),type=typ,min=np.atleast_1d(x.min(0)).tolist(),max=np.atleast_1d(x.max(0)).tolist()))
        buff.extend(x.tobytes());buff.extend(bytes(-len(buff)%4))
        return a
    for i,(name,v,f,color) in enumerate(parts):
        f=triangulate(f);v=v.astype('<f4')
        assert len(v)<65536
        n=normals(v,f).astype('<f4')
        print(gender,name,len(v),len(f),v.min(0),v.max(0))
        doc['scenes'][0]['nodes'].append(i)
        doc['nodes'].append(dict(mesh=i,name=name))
        doc['meshes'].append(dict(name=name,primitives=[dict(material=i,attributes=dict(POSITION=push(v,'VEC3'),NORMAL=push(n,'VEC3')),indices=push(f.ravel().astype('<u2'),'SCALAR'))]))
        doc['materials'].append(dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[*color,1.],metallicFactor=.0,roughnessFactor=.74)))
    doc['buffers']=[dict(byteLength=len(buff))]
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    path=out/(gender+'.glb')
    temp=root/(gender+'.glb.tmp')
    temp.write_bytes(struct.pack('<4sIII4s',b'glTF',2,len(js)+len(buff)+28,len(js),b'JSON')+js+struct.pack('<I4s',len(buff),b'BIN\0')+buff)
    temp.replace(path)
def pose(v,o):
    bones=json.loads((root/'default_weights.mhw').read_text())['weights']
    for side,sign,k in [('L',1,'l'),('R',-1,'r')]:
        def joint(part):return v[o['joint-'+k+'-'+part]].mean((0,1))
        shoulder,elbow=joint('shoulder'),joint('elbow')
        def rotate(keys,pivot,angles):
            w=np.zeros(len(v));total=np.zeros(len(v))
            for bone,values in bones.items():
                if not values:continue
                ids,val=np.array(values).T
                total[ids.astype(int)]+=val
                if bone.endswith('.'+side) and bone.startswith(keys): w[ids.astype(int)]+=val
            w/=np.maximum(total,.001)
            for i,j,theta in angles:
                a=np.deg2rad(theta)*w
                c,s=np.cos(a),np.sin(a)
                x,y=v[:,i]-pivot[i],v[:,j]-pivot[j]
                v[:,i],v[:,j]=pivot[i]+c*x-s*y,pivot[j]+s*x+c*y
        low=('lowerarm','wrist','finger','metacarpal','hand')
        rotate(low,elbow,[(1,2,31)])
        rotate(low+('upperarm',),shoulder,[(0,1,-27*sign)])
        print('arm',side,shoulder,joint('elbow'),joint('hand'))
def clothing(v,f,region,lo,hi,pad,cut=None):
    p=v[f].mean(1)
    x,y,z=p.T
    keep=(y>lo)&(y<hi)&(abs(x)<region)
    if cut is not None:keep |= cut(abs(x),y,z)
    q,t=compact(v,f[keep])
    e=np.stack((t,np.roll(t,-1,axis=1)),axis=2).reshape(-1,2)
    ed,cnt=np.unique(np.sort(e,axis=1),axis=0,return_counts=True)
    boundary=ed[cnt==1]
    bd=np.unique(boundary)
    for rep in range(4):
        n=np.zeros_like(q)
        np.add.at(n,boundary[:,0],q[boundary[:,1]])
        np.add.at(n,boundary[:,1],q[boundary[:,0]])
        n/=np.maximum(1,np.bincount(boundary.ravel(),minlength=len(q)))[:,None]
        q[bd]=.55*q[bd]+.45*n[bd]
    for end in [lo,hi]:
        ids=bd[abs(q[bd,1]-end)<.045]
        if cut is None or end==lo:q[ids,1]=end
    q,t=subdiv(q,t);q,t=subdiv(q,t)
    direction=normals(q,t)
    q+=direction*pad
    edges=np.stack((t,np.roll(t,-1,axis=1)),axis=2).reshape(-1,2)
    _,idx,cnt=np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    ed=edges[idx[cnt==1]]
    bd=np.unique(ed)
    # Ease the hems and roll their edges into the body.
    if cut is not None:
        weight=np.maximum(0,(q[:,1]-1.22)/.16).clip(0,1)
        high=np.maximum(0,(1.47-q[:,1])/.08).clip(0,1)
        q[:,1]-=.017*np.exp(-(q[:,0]/.059)**2)*weight*high
        q[:,0]*=1-.18*weight*np.clip((-q[:,2]-.01)/.09,0,1)
        # Project the edging to the shoulder blades, leaving a 3 mm fabric gap.
        body=v[:13380];body=body[(body[:,1]>1.24)&(body[:,1]<1.585)&(abs(body[:,0])<.17)]
        bq=q.copy()
        for i in np.flatnonzero((q[:,1]>1.345)&(abs(q[:,0])<.156)):
            rel=body-q[i]
            n=direction[i]
            lng=rel@n
            d2=np.sum(rel*rel,axis=1)-lng*lng
            close=(np.abs(lng)<.05)
            if not np.any(close): continue
            w=np.exp(-d2[close]/.00044)
            if w.sum()<.001:continue
            move=(lng[close]@w/w.sum())+.0075
            bq[i]+=n*np.clip(move,-.009,.013)*np.clip((q[i,1]-1.345)/.045,0,1)
        q=bq
        across=np.exp(-((q[:,2]+.025)/.070)**4)
        weight=np.clip((q[:,1]-1.437)/.061,0,1)*across
        q[:,1]+=.008*weight
        flare=np.exp(-((q[:,1]-1.338)/.038)**2)*np.clip((abs(q[:,0])-.115)/.035,0,1)
        q[:,0]+=np.sign(q[:,0])*.005*flare
    else:
        q+=direction*(.002*np.exp(-((q[:,1]-hi+.044)/.006)**2))[:,None]
    for depth in [.002,.014]:
        ids=np.zeros(len(q),int)
        ids[bd]=np.arange(len(bd))+len(q)
        new=q[bd]-direction[bd]*depth
        q=np.vstack((q,new))
        direction=np.vstack((direction,direction[bd]))
        t=np.vstack((t,np.hstack((ed[:,::-1],ids[ed]))))
        ed=ids[ed];bd=ids[bd]
    if cut is not None:
        # Smooth the rolled fabric where arm openings meet the straps.
        e=np.stack((t,np.roll(t,-1,axis=1)),2).reshape(-1,2)
        degree=np.maximum(np.bincount(e[:,0],minlength=len(q))[:,None],1)
        w=np.exp(-((q[:,1]-1.363)/.043)**2)*np.clip((abs(q[:,0])-.089)/.014,0,1)
        for rep in range(10):
            mesh=np.zeros_like(q)
            np.add.at(mesh,e[:,0],q[e[:,1]])
            q+=.34*w[:,None]*(mesh/degree-q)
    return q,t
def build(g):
    v,o=shape(g)
    f=o['body'];tight=o['helper-tights']
    male=g=='male'
    charcoal=[.016,.019,.027]
    clothes=[]
    # Fit the supplied helper garment over the hips.
    shorts=clothing(v,tight,.27,.68 if male else .704,1.054 if male else 1.073,.008)
    clothes.append(('shorts',*shorts,charcoal))
    if not male:
        top=clothing(v,tight,.161,1.212,1.381,.006,lambda x,y,z:(y>=1.37)&(y<1.547)&(x>.067)&(x<.112))
        clothes.append(('top',*top,charcoal))
    pose(v,o)
    # Relief in metres, gently reinforcing the athletic torso.
    if male:
        x,y,z=v[:f.max()+1].T
        a=np.abs(x)
        def bump(h,k,wx,wy):
            return np.exp(-((a-h)/wx)**2-((y-k)/wy)**2)
        front=np.clip((z-.045)/.04,0,1)
        front*=np.clip((.185-a)/.04,0,1)
        chest=.009*bump(.086,1.382,.063,.056)-.003*bump(.082,1.288,.057,.024)
        belly=sum(.0055*bump(.044,h,.034,.028) for h in [1.267,1.207,1.147])
        belly-=.002*bump(.001,1.213,.014,.124)
        z+=(chest+belly)*front
        z-=(.0035*bump(.077,1.35,.072,.097)-.0024*bump(0,1.34,.016,.121))*np.clip((-z-.04)/.05,0,1)
    parts=[('skin',v[:f.max()+1],f,[.67,.43,.31])]
    parts+=clothes
    eyes=compact(v,np.vstack((o['helper-r-eye'],o['helper-l-eye'])))
    parts.append(('eyes',*subdiv(*eyes),[.7,.54,.41]))
    parts.append(('hair',*hair(g,v[:f.max()+1],f),[.056,.042,.034]))
    parts+=detail(male,(parts[0][1],triangulate(f)),(parts[-2][1],triangulate(parts[-2][2])))
    glb(g,parts)
for g in ['male','female']:build(g)
