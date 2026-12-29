// Orthographic depth maps around the body estimate how much light reaches
// each skin vertex. The resulting occlusion values are baked into the HTML.
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3} from 'three';
import {readFileSync} from 'node:fs';
export async function occlusion(name) {
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(readFileSync(name)).buffer,'');
  const pieces=scene.children.filter(m=>m.isMesh);
  const surface=pieces.findIndex(o=>o.name==='skin');
  const count=pieces[surface].geometry.attributes.position.count;
  const samples=new Float32Array(count),total=new Float32Array(count);
  const N=768,S=(N-8)/2,depth=new Float32Array(N*N);
  const points=pieces.map(o=>new Float32Array(o.geometry.attributes.position.count*3));
  for(let it=0;it<56;it++) {
    const y=1-(it+.5)/28,k=Math.sqrt(1-y*y),phi=it*2.39996323;
    const z=new Vector3(k*Math.sin(phi),y,k*Math.cos(phi));
    const u=new Vector3(z.z,0,-z.x).normalize(),v=new Vector3().crossVectors(z,u);
    depth.fill(-100);
    for(let i=0;i<pieces.length;i++) {
      const g=pieces[i].geometry,p=g.attributes.position.array,t=g.index.array,s=points[i];
      for(let j=0;j<p.length;j+=3) {
        const a=p[j],b=p[j+1]-.92,c=p[j+2];
        s[j]=N/2+S*(a*u.x+b*u.y+c*u.z);
        s[j+1]=N/2+S*(a*v.x+b*v.y+c*v.z);
        s[j+2]=a*z.x+b*z.y+c*z.z;
      }
      for(let j=0;j<t.length;j+=3){
        const a=3*t[j],b=3*t[j+1],c=3*t[j+2];
        const ax=s[a],ay=s[a+1],az=s[a+2];
        const dx=s[b]-ax,dy=s[b+1]-ay,ex=s[c]-ax,ey=s[c+1]-ay;
        const area=dx*ey-dy*ex;
        if(Math.abs(area)<1e-5)continue;
        const x0=Math.ceil(Math.min(ax,s[b],s[c])),x1=Math.max(ax,s[b],s[c]);
        const y0=Math.ceil(Math.min(ay,s[b+1],s[c+1])),y1=Math.max(ay,s[b+1],s[c+1]);
        for(let l=y0;l<=y1;l++)for(let m=x0;m<=x1;m++){
          const r=((m-ax)*ey-(l-ay)*ex)/area, q=((l-ay)*dx-(m-ax)*dy)/area;
          if(r<0||q<0||r+q>1)continue;
          const d=az+(s[b+2]-az)*r+(s[c+2]-az)*q;
          depth[l*N+m]=Math.max(depth[l*N+m],d);
        }
      }
    }
    const p=points[surface],n=pieces[surface].geometry.attributes.normal.array;
    for(let i=0;i<count;i++){
      const j=3*i;
      const weight=n[j]*z.x+n[j+1]*z.y+n[j+2]*z.z;
      if(weight<=.08)continue;
      total[i]+=weight;
      const gap=depth[Math.round(p[j+1])*N+Math.round(p[j])]-p[j+2];
      if(gap*weight>.0027)samples[i]+=weight*Math.min(1,.17/gap);
    }
  }
  const ao=Float32Array.from(samples,(s,i)=>s/Math.max(1,total[i]));
  const t=pieces[surface].geometry.index.array;
  for(let k=0;k<2;k++){
    const sum=new Float32Array(count),weights=new Float32Array(count);
    for(let j=0;j<t.length;j+=3)for(let l=0;l<3;l++) {
      const a=t[j+l],b=t[j+(l+1)%3];
      sum[a]+=ao[b];weights[a]++;
      sum[b]+=ao[a];weights[b]++;
    }
    for(let i=0;i<count;i++) ao[i]=.6*ao[i]+.4*sum[i]/Math.max(1,weights[i]);
  }
  return Buffer.from(ao.map(x=>Math.round(x*255))).toString('base64');
}
