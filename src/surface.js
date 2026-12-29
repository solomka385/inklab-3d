import {Vector3, Quaternion, Triangle, BufferGeometry, Float32BufferAttribute} from 'three';

const V = Vector3;
const up = new V(0,1,0);
const vertex = (attr,i) => new V().fromBufferAttribute(attr,i);

// Weld UV seams by position. The adjacency graph prevents a tattoo applied to
// a shoulder from also being projected through space onto an adjacent surface.
export class Surface {
  constructor(mesh) {
    this.mesh=mesh;
    const g=mesh.geometry, pos=g.attributes.position, norm=g.attributes.normal;
    const nodes=[], weld=new Map(), map=[];
    for (let i=0;i<pos.count;i++) {
      const p=vertex(pos,i);
      const key=[p.x,p.y,p.z].map(v=>Math.round(v*1e6)).join('/');
      let id=weld.get(key);
      if (id===undefined) {
        id=nodes.length;
        weld.set(key,id);
        nodes.push({p,n:new V(),edges:new Set(),faces:[]});
      }
      nodes[id].n.add(vertex(norm,i));
      map.push(id);
    }
    for (const n of nodes) n.n.normalize();
    this.nodes=nodes;
    this.faces=[];
    for (let k=0;k<(g.index?.count||pos.count);k+=3) {
      const face=[k,k+1,k+2].map(j=>map[g.index?g.index.getX(j):j]);
      const id=this.faces.push(face)-1;
      face.forEach((v,i)=>{
        nodes[v].faces.push(id);
        nodes[v].edges.add(face[(i+1)%3]);
        nodes[v].edges.add(face[(i+2)%3]);
      });
    }
  }
  triangle(i) {
    return this.faces[i].map(index=>this.nodes[index]);
  }
  address(hit) {
    const [a,b,c]=this.triangle(hit.faceIndex);
    const bcoords=Triangle.getBarycoord(hit.point,a.p,b.p,c.p,new V());
    return {face:hit.faceIndex,bary:bcoords.toArray()};
  }
  anchor(address) {
    const p=new V(),n=new V();
    this.triangle(address.face).forEach((v,i)=>{
      p.addScaledVector(v.p,address.bary[i]);
      n.addScaledVector(v.n,address.bary[i]);
    });
    n.normalize();
    const right=new V().crossVectors(up,n);
    if(right.lengthSq()<.001) right.crossVectors(new V(0,0,-1),n);
    right.normalize();
    return {p,n,right,vertical:new V().crossVectors(n,right).normalize()};
  }
  // Propagate an orthonormal frame over the surface, always travelling from
  // nearby vertices outward. Blend estimates from multiple shorter paths.
  // The resulting 2D coordinates measure distance along the skin in metres.
  chart(address,radius) {
    const {p,n,right,vertical}=this.anchor(address);
    const queue=[], mapped=new Map(), triangles=new Set(), q=new Quaternion();
    const push=(id,d)=>{
      let k=queue.length;
      while(k>0) {
        const parent=(k-1)>>1;
        if(queue[parent].d<=d) break;
        queue[k]=queue[parent]; k=parent;
      }
      queue[k]={id,d};
    };
    const pop=()=>{
      const first=queue[0],last=queue.pop();
      if(queue.length){
        let k=0;
        while(k*2+1<queue.length) {
          let j=k*2+1;
          if(j+1<queue.length && queue[j+1].d<queue[j].d) j++;
          if(queue[j].d>=last.d) break;
          queue[k]=queue[j];k=j;
        }
        queue[k]=last;
      }
      return first;
    };
    const offer=(id,from)=>{
      const v=this.nodes[id],old=mapped.get(id);
      if(old?.done || v.n.dot(n)<-.54 || v.n.dot(from.n)<.18) return;
      const delta=v.p.clone().sub(from.p), len=delta.length(), d=len+from.d;
      if(d>radius+.027 || old && d>old.d+.75*len) return;
      q.setFromUnitVectors(from.n,v.n);
      const r=from.r.clone().applyQuaternion(q);
      const h=from.h.clone().applyQuaternion(q);
      const x=from.x+.5*(delta.dot(from.r)+delta.dot(r));
      const y=from.y+.5*(delta.dot(from.h)+delta.dot(h));
      const weight=1/Math.max(.0005,d-from.d);
      let item=old;
      if(!item) {
        item={p:v.p,n:v.n,d:Infinity,x:0,y:0,r:new V(),h:new V(),weight:0};
        mapped.set(id,item);
      }
      const t=weight/(item.weight+weight);
      item.x+=(x-item.x)*t;item.y+=(y-item.y)*t;
      item.r.lerp(r,t);item.h.lerp(h,t);
      item.weight+=weight;
      if(d<item.d) {item.d=d;push(id,d)}
    };
    const seed={p,n,r:right,h:vertical,d:0,x:0,y:0};
    for (const id of this.faces[address.face]) offer(id,seed);
    while(queue.length) {
      const {id}=pop(),from=mapped.get(id);
      if(from.done) continue;
      from.done=true;
      from.r.normalize();from.h.normalize();
      for(const f of this.nodes[id].faces) triangles.add(f);
      for(const to of this.nodes[id].edges) offer(to,from);
    }
    const coords=[], xy=[], uv=[];
    for(const f of triangles) {
      const tri=this.faces[f].map(id=>mapped.get(id));
      if(tri.some(v=>!v)) continue;
      const [a,b,c]=tri;
      if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<=0) continue;
      for(const v of tri) {
        coords.push(v.p.x,v.p.y,v.p.z);
        xy.push(v.x,v.y);
        uv.push(0,0);
      }
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(coords,3));
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
    return {geometry,xy,radius};
  }
}
export function updateUV(chart,w,h,angle,flipX,flipY) {
  const cs=Math.cos(angle),sn=Math.sin(angle),{xy,geometry}=chart,uv=geometry.attributes.uv;
  for(let i=0;i<xy.length;i+=2) {
    const x=xy[i],y=xy[i+1];
    uv.array[i]=.5+(cs*x-sn*y)/w*(flipX?-1:1);
    uv.array[i+1]=.5+(sn*x+cs*y)/h*(flipY?-1:1);
  }
  uv.needsUpdate=true;
}
