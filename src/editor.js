import {icon} from './icons.js';
import {makeCanvas,loadImage,prepareDesign} from './design.js';
import {$,clamp,wrap,view,presets,colors,scale,focus,fitZoom,setCamera,anchor,project,target,pick,pickTattoo,dimensions,updateStickers,initialize,useBody,exportPicture,paint,redraw} from './render.js';

const main=document.querySelector('main'),stage=$('stage'),outline=$('outline');
const mobile=matchMedia('(max-width:930px)');
const designs=[],snapshots=[];
let ready=false,comparing=false,placing=false,adding=false,editing=false,gesture=null;
let step=-1,noticeTimer,spin;
const state={gender:'male',tone:2,layers:[],current:0};
const active=()=>state.layers[state.current];
const press=(el,on)=>el.setAttribute('aria-pressed',String(on));
const sliders=[
  ['size','Размер',2,48,'см'],
  ['angle','Поворот',-180,180,'°'],
  ['opacity','Непрозрачность',0,100,'%']
];
function notify(text) {
  clearTimeout(noticeTimer);
  $('toast').textContent=text;
  $('toast').hidden=false;
  noticeTimer=setTimeout(()=>$('toast').hidden=true,2500);
}
function defaultSize(zone) {
  if(state.gender==='female'){
    if(zone==='back')return 10;
    if(zone==='chest')return 8;
    if(zone==='blade')return 10;
    if(zone==='neck')return 5;
    if(zone==='shoulder')return 19;
    if(zone==='waist')return 11;
  }
  return Math.round(presets[zone][5]*100);
}
function fitDesign(zone,design) {
  const {width,height}=designs[design].ink;
  const widthLimit={shoulder:14,forearm:10,blade:13,back:28,chest:17,waist:17,thigh:13,calf:11,neck:6}[zone];
  const allowance=widthLimit*(state.gender==='female' ? .88 : 1);
  return Math.min(defaultSize(zone),Math.round(allowance*Math.max(width,height)/width));
}
function preset(zone,design) {
  return {zone,address:target(zone),size:fitDesign(zone,design),angle:presets[zone][6],preset:true};
}
function makeLayer(design,zone) {
  return {...preset(zone,design),design,flipX:false,flipY:false,opacity:92,cut:!designs[design].original || designs[design].canCut};
}
function remember() {
  const serialized=JSON.stringify(state);
  if(snapshots[step]!==serialized) {
    snapshots.splice(step+1);
    snapshots.push(serialized);
    if(snapshots.length>70) snapshots.shift();
    step=snapshots.length-1;
  }
  $('undo').disabled=step<=0;
  $('redo').disabled=step>=snapshots.length-1;
}
function restore(delta) {
  if(!snapshots[step+delta]) return;
  step+=delta;
  Object.assign(state,JSON.parse(snapshots[step]));
  comparing=adding=editing=placing=false;
  useBody(state.gender,state.tone);
  if(active()){
    showOwn(active().design>=window.flashCatalog.length);
    if(!project(active()).visible) focus(active());
  }
  remember();
  sync();
}
function updateLabels() {
  const layer=active();
  if(!layer) return;
  for(const [key,,min,max] of sliders){
    $(key).value=layer[key];
    $(key).style.setProperty('--progress',((layer[key]-min)/(max-min)*100)+'%');
    const f=$(key+'Field');
    if(document.activeElement!==f) f.value=layer[key];
  }
}
function refreshLayers() {
  const existing=$('layers');
  const id=state.layers.map(l=>l.design).join('-');
  if(existing.dataset.list!==id){
    existing.dataset.list=id;
    existing.replaceChildren();
    state.layers.forEach((layer,i)=>{
      const design=designs[layer.design];
      const btn=document.createElement('button');
      btn.title=design.name;
      btn.setAttribute('aria-label','Татуировка '+(i+1)+' · '+design.name);
      btn.innerHTML='<img alt="" src="'+design.thumb+'">';
      btn.onclick=()=>{
        state.current=i;
        editing=true;adding=comparing=placing=false;
        showOwn(layer.design>=window.flashCatalog.length);
        focus(active());sync();
      };
      existing.append(btn);
    });
  }
  [...existing.children].forEach((el,i)=>press(el,i===state.current&&!adding));
  press($('add'),adding);
}
function sync() {
  const layer=active(), empty=!layer;
  useBody(state.gender,state.tone);
  press($('male'),state.gender==='male');
  press($('female'),state.gender==='female');
  [...$('tones').children].forEach((el,i)=>press(el,i===state.tone));
  for (const tile of document.querySelectorAll('.tile')) press(tile,!adding && Number(tile.dataset.id)===layer?.design);
  refreshLayers();
  $('settings').hidden=empty;
  $('noTattoo').hidden=!empty;
  $('reset').disabled=$('compare').disabled=$('locate').disabled=empty;
  $('cutRow').hidden=!designs[layer?.design]?.canCut;
  if(layer){
    $('cut').checked=layer.cut;
    press($('flipX'),layer.flipX);
    press($('flipY'),layer.flipY);
  }
  for(const el of $('zones').children) {
    const on=el.dataset.zone===layer?.zone;
    press(el,on);el.lastElementChild.hidden=!on;
  }
  $('zoneLabel').textContent=presets[layer?.zone]?.[0]||'Участок';
  press($('compare'),comparing);
  $('compare').title=comparing?'Показать тату':'Скрыть тату';
  $('compare').setAttribute('aria-label',$('compare').title);
  $('compare').innerHTML=icon(comparing?'hidden':'eye');
  press($('place'),placing);
  stage.classList.toggle('placing',placing);
  updateLabels();
  updateStickers(state.layers,designs,comparing);
  redraw();
}
function commit() {
  comparing=false;
  remember();
  sync();
}
function selectDesign(index) {
  if(!ready) return;
  $('toast').hidden=true;
  if(!active() || adding) {
    const zone=['shoulder','forearm','blade','calf','thigh','waist','neck','back','chest'].find(key=>!state.layers.some(l=>l.zone===key))||'shoulder';
    const layer=makeLayer(index,zone);
    state.current=state.layers.push(layer)-1;
    frameZone(layer);
    adding=false;
  } else {
    active().design=index;
    if(!active().resized) active().size=fitDesign(active().zone,index);
    active().cut=!designs[index].original || designs[index].canCut;
    if(!project(active()).visible) focus(active());
  }
  editing=true;placing=false;
  commit();
}
function frameZone(layer) {
  if(!layer?.zone) return focus(layer,true);
  const a=presets[layer.zone], p=anchor(layer).p;
  const yaw=a[4], rad=yaw*Math.PI/180;
  Object.assign(view,{yaw,pitch:2,y:clamp(p.y,.37,1.425),zoom:100,x:(p.x*Math.cos(rad)-p.z*Math.sin(rad))*.48});
  if(['shoulder','chest','blade','back','neck'].includes(layer.zone) && p.y>1.3) view.y=1.493;
  if(layer.zone==='shoulder') Object.assign(view,{x:0,pitch:4,yaw:126});
}
$('add').onclick=()=>{
  adding=!adding;placing=false;
  sync();
  if(adding){
    if(mobile.matches) showPanel('library');
    notify('Выберите ещё один эскиз');
  }
};
$('remove').onclick=()=>{
  state.layers.splice(state.current,1);
  state.current=Math.max(0,Math.min(state.current,state.layers.length-1));
  placing=adding=editing=false;
  if(active()) focus(active());
  commit();
};
$('place').onclick=()=>{
  placing=!placing;editing=placing;comparing=adding=false;
  if(placing) notify('Нажмите на кожу или перетащите тату');
  sync();
};
$('reset').onclick=()=>{
  const layer=active();
  state.layers[state.current]=makeLayer(layer.design,layer.zone || 'shoulder');
  frameZone(active());
  placing=editing=adding=false;commit();
};
$('locate').onclick=()=>{
  comparing=adding=false;
  focus(active(),true);editing=true;sync();
};
$('compare').onclick=()=>{comparing=!comparing;placing=false;editing=false;sync()};
$('undo').onclick=()=>restore(-1);
$('redo').onclick=()=>restore(1);
for (const gender of ['male','female']) $(gender).onclick=()=>{
  if(gender===state.gender) return;
  state.gender=gender;
  useBody(gender,state.tone);
  for(const layer of state.layers) {
    if(layer.preset && layer.zone) {
      // Preserve the address on homologous skin, except areas covered by the sports top.
      const zone=layer.zone;
      if(['chest','back','blade'].includes(zone)) layer.address=target(zone);
      if(!layer.resized) layer.size=fitDesign(zone,layer.design);
    }
  }
  editing=placing=false;
  commit();
};
[...$('tones').children].forEach((el,i)=>{
  el.style.setProperty('--tone',colors[i]);
  el.onclick=()=>{state.tone=i;commit()};
});
for (const [key,label,min,max,unit] of sliders) {
  const el=document.createElement('div');
  el.className='param';
  el.innerHTML='<div class="row"><label for="'+key+'">'+label+'</label>'+
    '<div class="value"><input id="'+key+'Field" aria-label="'+label+' ('+unit+')" type="number" step="1" min="'+min+'" max="'+max+'"><span>'+unit+'</span></div></div>'+
    '<input id="'+key+'" type="range" min="'+min+'" max="'+max+'" step="1">';
  $('sliders').append(el);
  const range=$(key),field=$(key+'Field');
  const adjust=value=>{
    active()[key]=clamp(Math.round(value),min,max);
    if(key==='size') active().resized=true;
    comparing=false;
    sync();
  };
  range.oninput=()=>adjust(+range.value);
  range.onchange=remember;
  field.onfocus=()=>field.select();
  field.onkeydown=e=>{
    if(e.key==='Escape'){field.value=active()[key];field.blur()}
    if(e.key==='Enter') field.blur();
  };
  field.onchange=()=>{
    if(field.value!=='') adjust(+field.value);
    field.value=active()[key];
    remember();
  };
}
for(const key of ['flipX','flipY']) $(key).onclick=()=>{active()[key]=!active()[key];commit()};
$('cut').onchange=()=>{active().cut=$('cut').checked;commit()};
function showZones(open) {
  if(open) $('zones').style.maxHeight=Math.max(68,$('dock').offsetTop-26)+'px';
  $('zones').hidden=!open;
  $('zone').setAttribute('aria-expanded',String(open));
}
for(const [zone,[label]] of Object.entries(presets)){
  const el=document.createElement('button');
  el.dataset.zone=zone;el.innerHTML=label+'<i>'+icon('check')+'</i>';
  el.onclick=()=>{
    if(active()){
      Object.assign(active(),preset(zone,active().design),{resized:false});
      frameZone(active());
    } else {
      frameZone({zone,address:target(zone)});
    }
    editing=placing=false;
    showZones(false);commit();
  };
  $('zones').append(el);
}
$('zone').onclick=()=>showZones($('zones').hidden);
document.addEventListener('pointerdown',e=>{
  if(!$('dock').contains(e.target)) showZones(false);
  cancelAnimationFrame(spin);
});
function spinTo(to) {
  cancelAnimationFrame(spin);
  const initial=view.yaw,delta=wrap(to-initial+180)-180,start=performance.now();
  editing=placing=false;press($('place'),false);stage.classList.remove('placing');
  function tick(time){
    const t=clamp((time-start)/275,0,1);
    view.yaw=wrap(initial+delta*(1-(1-t)**3));
    redraw(t<1);
    if(t<1) spin=requestAnimationFrame(tick);
  }
  spin=requestAnimationFrame(tick);
}
$('prev').onclick=()=>spinTo(view.yaw-45);
$('next').onclick=()=>spinTo(view.yaw+45);
$('rotation').onclick=()=>{view.x=0;view.pitch=0;spinTo(0)};
$('orbit').oninput=()=>{view.yaw=Number($('orbit').value);editing=false;redraw(true)};
$('orbit').onchange=()=>{redraw()};
function toggleFocus(){
  const full=document.body.classList.toggle('focus');
  $('expand').innerHTML=icon(full?'shrink':'expand');
  $('expand').title=full?'Свернуть':'Развернуть';
  $('expand').setAttribute('aria-label',$('expand').title);redraw();
}
$('expand').onclick=toggleFocus;
$('help').onclick=()=>$('guide').showModal();
$('close').onclick=()=>$('guide').close();
$('guide').onclick=e=>{
  const r=$('guide').getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) $('guide').close();
};
$('save').onclick=()=>{
  $('save').disabled=true;
  exportPicture().toBlob(blob=>{
    $('save').disabled=false;
    if(!blob) return notify('Не удалось создать PNG');
    const link=document.createElement('a');
    link.download='InkLab-3D-'+Date.now()+'.png';link.href=URL.createObjectURL(blob);
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    notify('PNG готов');
  });
};
// The two galleries share the same selection and history.
function showOwn(own) {
  press($('collectionTab'),!own);
  press($('ownTab'),own);
  $('own').hidden=!own;
  $('collection').hidden=own;
  $('empty').hidden=!own || $('own').childElementCount>0;
  $('collection').parentElement.scrollTo(0,0);
}
$('collectionTab').onclick=() => showOwn(false);
$('ownTab').onclick=() => showOwn(true);
function addDesign(design,own=false) {
  const index=designs.push(design)-1;
  const el=document.createElement('button');
  el.className='tile';
  el.dataset.id=index;
  el.title=design.name;
  el.setAttribute('aria-label',design.name);
  const {ink}=design;
  const scale=Math.min(1,350/Math.max(ink.width,ink.height));
  const thumb=makeCanvas(ink.width*scale,ink.height*scale);
  const ctx=thumb.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(ink,0,0,thumb.width,thumb.height);
  el.innerHTML='<img alt="" draggable="false" src="'+thumb.toDataURL()+'"><i>'+icon('check')+'</i>';
  design.thumb=el.querySelector('img').src;
  el.onclick=() => selectDesign(index);
  if (own) $('own').prepend(el);
  else $('collection').append(el);
  return index;
}
async function uploadFiles(files) {
  if (!ready || !files.length) return;
  let index,errors=0;
  for (const file of files) {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type) && !/\.(png|jpe?g|webp|svg)$/i.test(file.name)) {
      errors++;continue;
    }
    const url=URL.createObjectURL(file);
    try {
      const img=await loadImage(url);
      index=addDesign(prepareDesign(img,file.name),true);
    } catch {errors++}
    finally {URL.revokeObjectURL(url)}
  }
  if (index!==undefined) {
    $('count').hidden=false;
    $('count').textContent=$('own').childElementCount;
    showOwn(true);
    selectDesign(index);
  }
  if (errors) notify('Не удалось открыть файл. Выберите PNG, JPG, WEBP или SVG.');
}
$('upload').onclick=() => $('file').click();
$('file').onchange=() => {
  uploadFiles(Array.from($('file').files));
  $('file').value='';
};
document.addEventListener('paste',e => uploadFiles(Array.from(e.clipboardData.files)));
window.addEventListener('dragover',e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  $('dropOverlay').hidden=false;
});
window.addEventListener('dragleave',e => { if (!e.relatedTarget) $('dropOverlay').hidden=true });
window.addEventListener('drop',e => {
  e.preventDefault();
  $('dropOverlay').hidden=true;
  uploadFiles(Array.from(e.dataTransfer.files));
});
function showPanel(panel) {
  if (panel) main.dataset.active=panel;
  else delete main.dataset.active;
  for (const el of $('mobile').children) press(el,el.dataset.panel===panel);
  $('inspector').scrollTop=0;
  showZones(false);
}
for (const el of $('mobile').children) el.onclick=() => {
  const panel=el.dataset.panel;
  showPanel(main.dataset.active===panel ? null : panel);
};
mobile.onchange=() => showPanel(mobile.matches ? 'library' : null);
if (mobile.matches) showPanel('library');

function zoomTo(value,point,reference=view){
  const min=fitZoom(),before=scale()*reference.zoom/view.zoom;
  const zoom=clamp(value,min,320);
  view.zoom=zoom;
  if(point){
    view.x=reference.x+(point.x-stage.clientWidth/2)*(1/before-1/scale());
    view.y=reference.y-(point.y-stage.clientHeight/2)*(1/before-1/scale());
  }
  if(zoom===min){
    view.pitch=0;view.x=0;view.y=.92-8/scale();
  }
  limitPan();
  redraw();
}
function limitPan(){
  view.x=clamp(view.x,-.42,.42);
  view.y=clamp(view.y,.03,1.77);
}
$('minus').onclick=()=>zoomTo(20*Math.floor((view.zoom-1)/20));
$('plus').onclick=()=>zoomTo(20*Math.ceil((view.zoom+1)/20));
$('zoom').onclick=()=>{
  if(view.zoom<=fitZoom()+1) {
    if(active()) focus(active(),true);
    else Object.assign(view,{y:1.425,x:0,zoom:100});
    redraw();
  } else zoomTo(fitZoom());
};
function relative(e) {
  const r=stage.getBoundingClientRect();
  return {x:e.clientX-r.left,y:e.clientY-r.top};
}
stage.addEventListener('wheel',e=>{
  if(!ready||e.target.closest('.zones')) return;
  e.preventDefault();
  zoomTo(view.zoom*Math.exp(-e.deltaY*(e.ctrlKey ? .009 : .0018)),relative(e));
},{passive:false});
stage.oncontextmenu=e=>e.preventDefault();
const points=new Map();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const direction=(a,b)=>Math.atan2(a.y-b.y,a.x-b.x)*180/Math.PI;
const middle=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
function nearestZone(layer) {
  const {p}=anchor(layer),ax=Math.abs(p.x);
  if(p.y>1.515) return 'neck';
  if(p.y<.53) return 'calf';
  if(p.y<.95&&ax<.24) return 'thigh';
  if(ax>.165) return p.y<1.2?'forearm':'shoulder';
  if(p.z<0) return ax>.065&&p.y>1.28?'blade':'back';
  return p.y>1.26?'chest':'waist';
}
function moveLayer(pt,offset={x:0,y:0}) {
  const position=pick(pt.x+offset.x,pt.y+offset.y);
  if(!position || !active()) return false;
  const layer=active();
  layer.address=position;
  layer.preset=false;
  layer.zone=nearestZone(layer);
  updateStickers(state.layers,designs,false);
  redraw(true);return true;
}
stage.onpointerdown=e=>{
  if(!ready||e.target.closest('button,.tools,.dock,#orbitControl')||e.button>2) return;
  e.preventDefault();document.activeElement?.blur();
  stage.setPointerCapture(e.pointerId);
  const pt=relative(e);
  points.set(e.pointerId,pt);
  if(points.size>1) {
    const [a,b]=points.values();
    gesture={mode:'pinch',length:distance(a,b)||1,start:middle(a,b),view:{...view}};
    editing=false;return;
  }
  const handle=e.target.closest('[data-adjust]')?.dataset.adjust;
  const tattoo=handle || comparing?-1:pickTattoo(pt.x,pt.y);
  const pan=e.button!==0||e.shiftKey;
  if(!pan&&tattoo>=0&&tattoo!==state.current&&!placing){
    state.current=tattoo;
    showOwn(active().design>=window.flashCatalog.length);sync();
  }
  const center=active()?project(active()):null;
  const mode=pan?'pan':handle||(placing||tattoo>=0||outline.contains(e.target)?'move':'rotate');
  const offset=mode==='move'&&!placing?{x:center.x-pt.x,y:center.y-pt.y}:{x:0,y:0};
  gesture={mode,offset,pt,center,view:{...view},before:{...active()},moved:false};
  editing=!['pan','rotate'].includes(mode);
  if(placing&&!pan && mode==='move') moveLayer(pt);
  redraw();
};
stage.onpointermove=e=>{
  if(!gesture||!points.has(e.pointerId))return;
  const pt=relative(e);
  points.set(e.pointerId,pt);
  const {mode,view:initial,before,center}=gesture;
  if(mode==='pinch'){
    const [a,b]=points.values();
    const m=middle(a,b);
    zoomTo(initial.zoom*distance(a,b)/gesture.length,gesture.start,initial);
    view.x-=(m.x-gesture.start.x)/scale();view.y+=(m.y-gesture.start.y)/scale();
    limitPan();redraw(true);return;
  }
  const dx=pt.x-gesture.pt.x,dy=pt.y-gesture.pt.y;
  if(!gesture.moved&&Math.hypot(dx,dy)<3) return;
  gesture.moved=true;
  stage.classList.add('moving');
  if(mode==='rotate'){
    view.yaw=wrap(initial.yaw-dx*320/stage.clientWidth);
    view.pitch=clamp(initial.pitch+dy*100/stage.clientHeight,-55,55);
  } else if(mode==='pan'){
    view.x=initial.x-dx/scale();view.y=initial.y+dy/scale();
    limitPan();
  } else if(mode==='move'){
    moveLayer(pt,gesture.offset);
  } else {
    if(mode==='scale'){
      active().size=clamp(Math.round(before.size*distance(pt,center)/distance(gesture.pt,center)),2,48);
      active().resized=true;
    } else {
      active().angle=wrap(Math.round(before.angle+direction(pt,center)-direction(gesture.pt,center))+180)-180;
    }
    updateLabels();updateStickers(state.layers,designs,false);
  }
  redraw(true);
};
function finish(e) {
  if(!points.delete(e.pointerId)||!gesture) return;
  const {mode}=gesture;
  gesture=null;
  stage.classList.remove('moving');
  if(!['rotate','pan','pinch'].includes(mode)){
    placing=false;
    commit();
  }
  redraw();
}
stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=finish;
stage.ondblclick=e=>{
  if(e.target!==$('preview') || !active()||comparing) return;
  if(moveLayer(relative(e))){editing=true;commit()}
};
document.onkeydown=e=>{
  if(!ready||$('guide').open||e.target.matches('input[type=number]'))return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();restore(e.shiftKey?1:-1);return}
  if(e.key==='Escape'){
    if(!$('zones').hidden) showZones(false);
    else if(document.body.classList.contains('focus')) toggleFocus();
    else if(placing||adding||editing){placing=adding=editing=false;sync()}
    else showPanel(null);
  }
  if(e.target.matches('input'))return;
  if(['Backspace','Delete'].includes(e.key)&&active()){e.preventDefault();$('remove').click()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();spinTo(view.yaw+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?45:10));
  }
};
function draw(){
  if(!ready) return;
  paint();
  $('zoom').textContent=Math.round(view.zoom)+'%';
  $('zoom').title=view.zoom<=fitZoom()+1?'Приблизить модель':'Показать модель в полный рост';
  $('zoom').setAttribute('aria-label',$('zoom').title);
  $('minus').disabled=view.zoom<=fitZoom()+.01;
  $('plus').disabled=view.zoom>=320;
  const l=active();
  outline.hidden=true;
  if(l&&editing&&!comparing) {
    const center=project(l);
    if(!center.visible) return;
    const size=dimensions(l,designs);
    const w=Math.max(26,size.w*scale()+12),h=Math.max(26,size.h*scale()+12);
    if(gesture?.mode!=='turn') $('turn').classList.toggle('above',center.y+h/2+45>$('dock').offsetTop);
    outline.hidden=false;
    Object.assign(outline.style,{width:w+'px',height:h+'px',transform:'translate('+(center.x-w/2)+'px,'+(center.y-h/2)+'px) rotate('+l.angle+'deg)'});
  }
}
stage.addEventListener('paint',draw);
new ResizeObserver(()=>{if(ready)redraw()}).observe(stage);
async function start(){
  const [img]=await Promise.all([loadImage(window.inkMedia.flash),initialize()]);
  for(const box of window.flashCatalog) addDesign(prepareDesign(img,box.name,box));
  state.layers.push(makeLayer(0,'shoulder'));
  frameZone(active());
  ready=true;
  $('loading').hidden=true;$('save').disabled=false;
  main.inert=false;
  remember();sync();draw();
}
start().catch(e=>{
  console.error(e);
  $('loading').textContent='Ошибка загрузки 3D-модели. Откройте index.html в Chrome или Safari.';
});
