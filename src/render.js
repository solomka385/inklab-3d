import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Surface,updateUV} from './surface.js';
import {softwareRender} from './software.js';

export const $=id=>document.getElementById(id);
export const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export const deg=Math.PI/180;
export const colors=['#f0e2d4','#e5c4aa','#d19b77','#a66b4b','#774831'];
export const wrap=value=>(value%360+360)%360;
const V=T.Vector3;
const stage=$('stage'), preview=$('preview');
const models={};
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);
const ray=new T.Raycaster(), textureCache=new WeakMap();

let renderer,body,stickers=[],currentTone;
export const view={yaw:62,pitch:3,y:1.425,zoom:100,x:0};
export const presets={
  shoulder:['Плечо',.224,1.366,-.031,116,.227,6],
  forearm:['Предплечье',.265,1.075,.026,58,.168,-4],
  blade:['Лопатка',.1,1.405,-.07,161,.184,0],
  back:['Спина',0,1.334,-.09,180,.33,0],
  chest:['Грудь',.084,1.39,.10,14,.155,0],
  waist:['Живот',0,1.116,.11,0,.165,0],
  thigh:['Бедро',.145,.608,.08,18,.118,0],
  calf:['Голень',.17,.36,-.03,161,.174,4],
  neck:['Шея',.04,1.587,-.033,124,.06,0],
};
function material(name) {
  const skin=name==='skin', hair=name==='hair';
  const palette={skin:colors[1],hair:'#312827',eyes:'#ece4db',iris:'#644b3f',brows:'#493529',pupil:'#1e1817'};
  const color=palette[name]||'#232429';
  return new T.MeshStandardMaterial({name,color,roughness:skin ? .62 : hair ? .65 : name==='pupil' ? .21 : .83,
    metalness:0,side:skin ? T.FrontSide : T.DoubleSide});
}
function fromBase64(data) {
  if(Uint8Array.fromBase64) return Uint8Array.fromBase64(data).buffer;
  const bin=atob(data),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return bytes.buffer;
}
async function loadBody(gender) {
  const {scene:group}=await new GLTFLoader().parseAsync(fromBase64(window.inkMedia[gender]),'');
  group.updateMatrixWorld(true);
  const items=[];
  let skin;
  group.traverse(o=>{
    if(!o.isMesh) return;
    const name=(o.material.name || o.name).toLowerCase().split('.')[0];
    const geo=o.geometry.clone().applyMatrix4(o.matrixWorld);
    if(!geo.attributes.normal) geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material(name));
    mesh.name=name;items.push(mesh);
    if(name==='skin') skin=mesh;
  });
  if(!skin) throw Error('Нет поверхности кожи');
  const ao=new Uint8Array(fromBase64(window.inkMedia[gender+'AO']));
  const shades=new Float32Array(ao.length*3);
  for(let i=0;i<ao.length;i++) {
    const v=Math.max(.15,Math.pow(1-ao[i]/255,1.6));
    shades.set([v,.98*v+.02*v*v,.94*v+.06*v*v],3*i);
  }
  skin.geometry.setAttribute('color',new T.BufferAttribute(shades,3));
  skin.material.vertexColors=true;
  const model={items,skin,surface:new Surface(skin),group:new T.Group(),gender};
  model.group.add(...items);
  models[gender]=model;
}
function makeLights() {
  scene.add(new T.HemisphereLight(0xfffaf7,0xe9d9cf,.85));
  camera.add(new T.DirectionalLight(0xfff7f1,2.65));
  camera.children[0].position.set(-4.3,4.7,2.9);
  const edge=new T.DirectionalLight(0xf6faff,2.5);
  edge.position.set(3.8,2,-3);
  const soft=new T.DirectionalLight(0xfff9f3,.26);
  soft.position.set(.9,.2,3);
  camera.add(edge,soft);
  for(const light of [camera.children[0],edge,soft]) {
    const target=new T.Object3D();
    camera.add(target);
    light.target=target;
  }
  scene.add(camera);
}
export function useBody(gender,tone) {
  if(body!==models[gender]){
    if(body) scene.remove(body.group);
    body=models[gender];scene.add(body.group);currentTone=-1;
    clearStickers();
  }
  if(currentTone!==tone) {
    body.skin.material.color.set(colors[tone]);
    currentTone=tone;
  }
}
function drawTo(canvas,interactive=false) {
  if(!renderer){
    softwareRender(canvas,camera,[...body.items,...stickers.map(o=>o.mesh)],interactive);
    return;
  }
  if(renderer.domElement.width!==canvas.width||renderer.domElement.height!==canvas.height) renderer.setSize(canvas.width,canvas.height,false);
  renderer.render(scene,camera);
  const ctx=canvas.getContext('2d');
  ctx.globalCompositeOperation='copy';ctx.drawImage(renderer.domElement,0,0);
  ctx.globalCompositeOperation='source-over';
}
function positionCamera({yaw,pitch,y,x},w,h) {
  const a=yaw*deg,b=pitch*deg;
  const look=new V(x*Math.cos(a),y,-x*Math.sin(a));
  camera.position.set(3*Math.sin(a)*Math.cos(b),3*Math.sin(b),3*Math.cos(a)*Math.cos(b)).add(look);
  camera.lookAt(look);
  Object.assign(camera,{left:-w/2,right:w/2,top:h/2,bottom:-h/2});
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}
export async function initialize() {
  const canvas=document.createElement('canvas');
  try {
    const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
    if(context) {
      renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
      renderer.setClearColor(0,0);
      canvas.addEventListener('webglcontextlost',event=>{
        event.preventDefault();renderer=null;redraw();
      });
    }
  } catch {renderer=null}
  stage.dataset.renderer=renderer?'webgl':'software';
  makeLights();
  await Promise.all(['male','female'].map(loadBody));
  for (const gender of ['female','male']) {
    useBody(gender,1);
    const canvas=$('thumb-'+gender);
    canvas.width=300;canvas.height=178;
    positionCamera({yaw:28,pitch:1,y:1.56,x:0},1.065,.632);
    drawTo(canvas);
  }
  if(models.male.surface.faces.length!==models.female.surface.faces.length) throw Error('Несовместимые модели');
}
export function fitZoom() {
  const {width:w,height:h}=stage.getBoundingClientRect();
  return Math.max(6,Math.floor(Math.min(w/.95,(h-148)/1.9)/baseScale()*100));
}
function baseScale(){
  return Math.min(stage.clientHeight/.925,stage.clientWidth/.79);
}
export function scale(){
  return baseScale()*view.zoom/100;
}
export function setCamera() {
  const s=scale();
  positionCamera(view,stage.clientWidth/s,stage.clientHeight/s);
}
function hitAt(x,y,meshes=body.items) {
  ray.setFromCamera({x:x/stage.clientWidth*2-1,y:1-y/stage.clientHeight*2},camera);
  return ray.intersectObjects(meshes,false)[0];
}
export function pick(x,y) {
  const hit=hitAt(x,y);
  if(!hit || hit.object!==body.skin) return null;
  return body.surface.address(hit);
}
export function pickTattoo(x,y) {
  const hit=hitAt(x,y);
  if(!hit || hit.object!==body.skin) return -1;
  for(let i=stickers.length-1;i>=0;i--) {
    const s=stickers[i],match=hitAt(x,y,[s.mesh]);
    if(match && Math.abs(match.distance-hit.distance)<.0008 && Math.abs(match.uv.x-.5)<.51 && Math.abs(match.uv.y-.5)<.51) return i;
  }
  return -1;
}
export function target(zone) {
  let [,x,y,z,yaw]=presets[zone];
  if(body.gender==='female'){
    if(zone==='forearm'){x=.238;z=0}
    if(zone==='shoulder'){x=.201;z=-.03}
    if(zone==='chest') {x=.041;y=1.47}
    if(zone==='back') y=1.143;
    if(zone==='neck') y=1.58;
    if(zone==='blade') {x=.132;y=1.423}
  }
  const normal=new V(Math.sin(yaw*deg),0,Math.cos(yaw*deg));
  const point=new V(x,y,z);
  ray.set(point.clone().addScaledVector(normal,1.8),normal.clone().negate());
  const hits=ray.intersectObject(body.skin,false);
  if(hits[0]) return body.surface.address(hits[0]);
  // Find the nearest outward-facing point in case a preset falls near an edge.
  let score=Infinity,face=0;
  body.surface.faces.forEach(([a],i)=>{
    const node=body.surface.nodes[a];
    const d=node.p.distanceTo(point)+.05*(1-node.n.dot(normal));
    if(d<score) {score=d;face=i}
  });
  return {face,bary:[1,0,0]};
}
export function anchor(layer) {
  return body.surface.anchor(layer.address);
}
export function focus(layer,resetScale=false) {
  if(!layer) return;
  const {p,n}=anchor(layer);
  const yaw=wrap(Math.atan2(n.x,n.z)/deg);
  view.yaw=yaw;
  view.pitch=clamp(Math.asin(n.y)/deg*.4,-18,18);
  if(resetScale) view.zoom=100;
  view.x=clamp(p.x*Math.cos(yaw*deg)-p.z*Math.sin(yaw*deg),-.31,.31)*.72;
  view.y=clamp(p.y,.37,1.425);
}
export function project(layer) {
  const {p,n}=anchor(layer), a=p.clone().project(camera);
  const x=(a.x+1)*stage.clientWidth/2, y=(1-a.y)*stage.clientHeight/2;
  const visible=n.dot(camera.getWorldDirection(new V()))<-.12 && (hitAt(x,y)?.point.distanceTo(p)??99)<.002;
  return {x,y,visible};
}
function texture(image) {
  if(textureCache.has(image)) return textureCache.get(image);
  const canvas=document.createElement('canvas');
  const padX=Math.ceil(image.width*.06),padY=Math.ceil(image.height*.06);
  canvas.width=image.width+2*padX;canvas.height=image.height+2*padY;
  canvas.getContext('2d').drawImage(image,padX,padY);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  tex.userData.fx=canvas.width/image.width;tex.userData.fy=canvas.height/image.height;
  textureCache.set(image,tex);
  return tex;
}
function removeSticker(s) {
  scene.remove(s.mesh);
  s.mesh.geometry.dispose();s.mesh.material.dispose();
}
function clearStickers() {
  stickers.forEach(removeSticker);
  stickers=[];
}
export function dimensions(layer,designs) {
  const design=designs[layer.design];
  const image=layer.cut?design.ink:design.original || design.ink;
  const d=layer.size/100/Math.max(image.width,image.height);
  return {w:image.width*d,h:image.height*d,image};
}
export function updateStickers(layers,designs,hidden) {
  const count=hidden?0:layers.length;
  while(stickers.length>count) removeSticker(stickers.pop());
  for(let i=0;i<count;i++) {
    const layer=layers[i], {w,h,image}=dimensions(layer,designs);
    const radius=Math.hypot(w,h)*.54;
    const key=[layer.address.face,...layer.address.bary].join(':');
    let s=stickers[i];
    if(!s || s.key!==key || s.chart.radius<radius) {
      const chart=body.surface.chart(layer.address,radius+.018);
      if(!s) {
        const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.35,polygonOffsetUnits:-1,
          premultipliedAlpha:true,blending:T.CustomBlending,blendDst:T.OneMinusSrcAlphaFactor,blendSrc:T.DstColorFactor,
          blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});
        const mesh=new T.Mesh(chart.geometry,mat);
        mesh.userData.ink=true;mesh.renderOrder=10+i;
        scene.add(mesh);s=stickers[i]={mesh};
      } else {
        s.mesh.geometry.dispose();s.mesh.geometry=chart.geometry;
      }
      Object.assign(s,{key,chart});
    }
    const mat=s.mesh.material,tex=texture(image);
    mat.map=tex;
    mat.opacity=layer.opacity/100;
    mat.userData.raw=!layer.cut;
    mat.blendSrc=layer.cut?T.DstColorFactor:T.OneFactor;
    updateUV(s.chart,w*tex.userData.fx,h*tex.userData.fy,layer.angle*deg,layer.flipX,layer.flipY);
  }
}
let frame=0,live=false;
export function redraw(interactive=false) {
  live=interactive;
  if(frame) return;
  frame=requestAnimationFrame(()=>{
    frame=0;
    stage.dispatchEvent(new Event('paint'));
  });
}
export function paint() {
  setCamera();
  const dpr=Math.min(window.devicePixelRatio || 1,renderer?2:1.35);
  const w=Math.round(stage.clientWidth*dpr),h=Math.round(stage.clientHeight*dpr);
  if(preview.width!==w||preview.height!==h) {preview.width=w;preview.height=h}
  drawTo(preview,live);
  $('azimuth').textContent=Math.round(wrap(view.yaw))%360+'°';
  if(document.activeElement!==$('orbit')) $('orbit').value=wrap(view.yaw);
  $('orbit').style.setProperty('--pos',(wrap(view.yaw)/3.6)+'%');
}
export function exportPicture() {
  const canvas=document.createElement('canvas'),out=document.createElement('canvas');
  const w=stage.clientWidth,h=stage.clientHeight,factor=Math.min(3,2100/Math.max(w,h));
  canvas.width=out.width=Math.round(w*factor);canvas.height=out.height=Math.round(h*factor);
  setCamera();drawTo(canvas);
  const ctx=out.getContext('2d');
  const gradient=ctx.createRadialGradient(out.width*.44,out.height*.29,0,out.width*.48,out.height*.42,Math.max(out.width,out.height)*.81);
  gradient.addColorStop(0,'#f1f0eb');gradient.addColorStop(1,'#bdbcb7');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,out.width,out.height);
  ctx.drawImage(canvas,0,0);
  return out;
}
