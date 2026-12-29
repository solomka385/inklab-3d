// Orthographic fallback for webviews without WebGL2. Use the same meshes,
// transforms and UVs as the GPU path, including real depth at every pixel.
const frames = new WeakMap();
const textures = new WeakMap();
const stride = 6; // screen x/y, camera depth, normal x/y/z (or tattoo u/v)

function frameFor(canvas, interactive) {
  const count = canvas.width * canvas.height;
  const scale = interactive ? Math.min(1, Math.sqrt(420000/count)) : count < 530000 ? 2 : 1;
  const w = Math.max(1,Math.round(canvas.width * scale));
  const h = Math.max(1,Math.round(canvas.height * scale));
  let frame = frames.get(canvas);
  if (!frame || frame.w !== w || frame.h !== h) {
    const target = scale === 1 ? canvas : document.createElement('canvas');
    if (target !== canvas) { target.width = w; target.height = h; }
    const ctx = target.getContext('2d');
    frame = {
      ctx,w,h, image:ctx.createImageData(w,h), depth:new Float32Array(w*h),
      surface:new Uint8Array(w*h), vertices:new Float32Array(0)
    };
    frames.set(canvas,frame);
  }
  frame.depth.fill(Infinity);
  frame.surface.fill(0);
  frame.image.data.fill(0);
  return frame;
}

// Premultiplied samples keep line art clean when filtering across alpha edges.
function getInk(texture) {
  const image = texture.image;
  let cached = textures.get(image);
  if (cached?.version === texture.version) return cached;
  const w=image.width, h=image.height;
  const data=image.getContext('2d').getImageData(0,0,w,h).data;
  for (let i=0;i<data.length;i+=4) {
    const a=data[i+3]/255;
    data[i]*=a;
    data[i+1]*=a;
    data[i+2]*=a;
  }
  cached={levels:[{w,h,data}],version:texture.version};
  textures.set(image,cached);
  return cached;
}

function inkLevel(ink, lod) {
  const levels=ink.levels;
  while (levels.length<=lod) {
    const prev=levels[levels.length-1];
    if (prev.w<2 || prev.h<2) return prev;
    const w=prev.w>>1,h=prev.h>>1,d=prev.data;
    const data=new Uint8ClampedArray(w*h*4);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const i=(y*prev.w+x)*8, j=i+prev.w*4;
      for (let c=0;c<4;c++) data[(y*w+x)*4+c]=(d[i+c]+d[i+4+c]+d[j+c]+d[j+4+c])*.25;
    }
    levels.push({w,h,data});
  }
  return levels[lod];
}

function project(frame,camera,mesh,ink) {
  const attrs=mesh.geometry.attributes;
  const p=attrs.position,n=attrs.normal,uv=attrs.uv;
  if (frame.vertices.length < p.count*stride) frame.vertices=new Float32Array(p.count*stride);
  const a=frame.vertices;
  const mv=camera.matrixWorldInverse.clone().multiply(mesh.matrixWorld);
  const m=camera.projectionMatrix.clone().multiply(mv).elements;
  const normal=mv.clone().invert().transpose().elements;
  const v=mv.elements;
  const flipY=ink && mesh.material.map.flipY!==false;
  for (let i=0,j=0;i<p.count;i++,j+=stride) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    a[j]=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*frame.w*.5-.5;
    a[j+1]=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*frame.h*.5-.5;
    a[j+2]=-(v[2]*x+v[6]*y+v[10]*z+v[14]);
    if (ink) {
      a[j+3]=uv.getX(i);
      a[j+4]=flipY ? 1-uv.getY(i) : uv.getY(i);
    } else {
      const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
      const u=normal[0]*nx+normal[4]*ny+normal[8]*nz;
      const b=normal[1]*nx+normal[5]*ny+normal[9]*nz;
      const c=normal[2]*nx+normal[6]*ny+normal[10]*nz;
      const inv=1/Math.sqrt(u*u+b*b+c*c || 1);
      a[j+3]=u*inv; a[j+4]=b*inv; a[j+5]=c*inv;
    }
  }
}

function rasterize(frame,camera,mesh,skinOnly) {
  const {geometry,material}=mesh;
  if (!mesh.visible || !material.visible || !geometry.attributes.position.count) return;
  const ink=mesh.userData.ink ? getInk(material.map) : null;
  project(frame,camera,mesh,ink);
  const {vertices:a,w,h,depth,surface}=frame;
  const pixels=frame.image.data;
  const idx=geometry.index?.array;
  const count=idx ? idx.length : geometry.attributes.position.count;
  const color=material.color?.clone().convertLinearToSRGB();
  const red=(color?.r??1)*255,green=(color?.g??1)*255,blue=(color?.b??1)*255;
  const skin=!skinOnly || isSkin(mesh) ? 1 : 0;
  const opacity=material.opacity/255,raw=material.userData.raw;
  const {near,far}=camera;
  for (let tri=0;tri<count;tri+=3) {
    let i=(idx ? idx[tri] : tri)*stride;
    let j=(idx ? idx[tri+1] : tri+1)*stride;
    let k=(idx ? idx[tri+2] : tri+2)*stride;
    const winding=(a[j]-a[i])*(a[k+1]-a[i+1])-(a[k]-a[i])*(a[j+1]-a[i+1]);
    if (!ink && material.side!==2 && (material.side===1 ? winding<0 : winding>0)) continue;
    if (Math.abs(winding)<1e-7) continue;
    // Sort corners by height. Scan exactly the covered interval per row.
    if (a[i+1]>a[j+1]) {const tmp=i;i=j;j=tmp}
    if (a[j+1]>a[k+1]) {const tmp=j;j=k;k=tmp}
    if (a[i+1]>a[j+1]) {const tmp=i;i=j;j=tmp}
    const x0=a[i],y0=a[i+1],x1=a[j],y1=a[j+1],x2=a[k],y2=a[k+1];
    const yMin=Math.max(0,Math.ceil(y0)),yEnd=Math.min(h,Math.ceil(y2));
    if (yMin>=yEnd || Math.max(x0,x1,x2)<0 || Math.min(x0,x1,x2)>=w) continue;
    const dx1=x1-x0,dy1=y1-y0,dx2=x2-x0,dy2=y2-y0;
    const invArea=1/(dx1*dy2-dx2*dy1);
    const sx=dy2*invArea,sy=-dx2*invArea,tx=-dy1*invArea,ty=dx1*invArea;
    const z0=a[i+2],z1=a[j+2]-z0,z2=a[k+2]-z0,dz=z1*sx+z2*tx;
    const u0=a[i+3],u1=a[j+3]-u0,u2=a[k+3]-u0,du=u1*sx+u2*tx;
    const v0=a[i+4],v1=a[j+4]-v0,v2=a[k+4]-v0,dv=v1*sx+v2*tx;
    const n0=a[i+5],n1=a[j+5]-n0,n2=a[k+5]-n0,dn=n1*sx+n2*tx;
    const long=dx2/dy2,upper=dy1 ? dx1/dy1 : 0,lower=y2!==y1 ? (x2-x1)/(y2-y1) : 0;
    let map;
    if (ink) {
      const base=ink.levels[0];
      const spread=Math.max(Math.abs(du)*base.w,Math.abs(dv)*base.h,Math.abs(u1*sy+u2*ty)*base.w,Math.abs(v1*sy+v2*ty)*base.h);
      map=inkLevel(ink,Math.floor(Math.log2(Math.max(1,spread))));
    }
    for (let y=yMin;y<yEnd;y++) {
      const left=x0+(y-y0)*long;
      const right=y<y1 ? x0+(y-y0)*upper : x1+(y-y1)*lower;
      const start=Math.max(0,Math.ceil(Math.min(left,right)));
      const end=Math.min(w,Math.ceil(Math.max(left,right)));
      if (end<=start) continue;
      const s=(start-x0)*sx+(y-y0)*sy, t=(start-x0)*tx+(y-y0)*ty;
      let z=z0+z1*s+z2*t,u=u0+u1*s+u2*t,v=v0+v1*s+v2*t,n=n0+n1*s+n2*t;
      for (let q=y*w+start,last=y*w+end;q<last;q++,z+=dz,u+=du,v+=dv,n+=dn) {
        const p=q*4;
        if (ink) {
          if (!surface[q] || z>depth[q]+.00015 || z<depth[q]-.009 || u<0 || v<0 || u>1 || v>1) continue;
          const xx=u*(map.w-1),yy=v*(map.h-1),ix=xx|0,iy=yy|0;
          const fx=xx-ix,fy=yy-iy,d=map.data;
          const b0=(iy*map.w+ix)*4,b1=ix+1<map.w ? b0+4 : b0;
          const row=iy+1<map.h ? map.w*4 : 0;
          const aa=(1-fx)*(1-fy)*opacity,ab=fx*(1-fy)*opacity;
          const ba=(1-fx)*fy*opacity,bb=fx*fy*opacity;
          const alpha=d[b0+3]*aa+d[b1+3]*ab+d[b0+row+3]*ba+d[b1+row+3]*bb;
          for (let c=0;c<3;c++) {
            const value=d[b0+c]*aa+d[b1+c]*ab+d[b0+row+c]*ba+d[b1+row+c]*bb;
            pixels[p+c]=raw ? pixels[p+c]*(1-alpha)+255*value : pixels[p+c]*(1-alpha+value);
          }
          continue;
        }
        if (z>=depth[q] || z<near || z>far) continue;
        depth[q]=z;
        surface[q]=skin;
        // Warm key, cooler edge light and a broad satin highlight.
        const norm=1/Math.sqrt(u*u+v*v+n*n || 1);
        const nx=u*norm,ny=v*norm,nz=n*norm;
        const key=-.585*nx+.573*ny+.574*nz;
        const diffuse=.54+.085*ny+.46*(.5*key+.5*Math.sqrt(key*key+.08));
        const rim=Math.max(0,.84*nx+.34*ny-.4*nz);
        const spec=Math.max(0,-.33*nx+.323*ny+.886*nz);
        const spec4=spec*spec*spec*spec;
        const gloss=spec4*spec4*spec4*spec4;
        const edge=rim*rim*(skin?51:31);
        const shine=gloss*(skin?18:8);
        pixels[p]=red*diffuse+shine+edge*.85;
        pixels[p+1]=green*diffuse+shine*.95+edge*.95;
        pixels[p+2]=blue*diffuse+shine*.9+edge;
        pixels[p+3]=255;
      }
    }
  }
}

function isSkin(mesh) {
  return /skin/i.test(mesh.name) || /skin/i.test(mesh.material.name);
}

export function softwareRender(canvas,camera,meshes,interactive=false) {
  if (!canvas.width || !canvas.height) return;
  const frame=frameFor(canvas,interactive);
  const skinOnly=meshes.some(isSkin);
  for (const mesh of meshes) rasterize(frame,camera,mesh,skinOnly);
  frame.ctx.putImageData(frame.image,0,0);
  if (frame.ctx.canvas!==canvas) {
    const ctx=canvas.getContext('2d');
    ctx.save();
    ctx.globalCompositeOperation='copy';
    ctx.imageSmoothingQuality=interactive ? 'low' : 'high';
    ctx.drawImage(frame.ctx.canvas,0,0,canvas.width,canvas.height);
    ctx.restore();
  }
}
