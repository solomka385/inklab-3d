import {clamp} from './render.js';
function makeCanvas(w,h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas;
}
function loadImage(src) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}

// Convert paper to alpha in unpremultiplied color space. A colored ink stroke
// keeps its hue and existing transparency, including anti-aliased edges.
function prepareDesign(img,name,box) {
  const {x,y,w,h,exclude} = box || {x:0,y:0,w:img.naturalWidth,h:img.naturalHeight};
  if (!w || !h) throw Error('Нет изображения');
  const factor = Math.min(1,1800/Math.max(w,h));
  const width = Math.max(1,Math.round(w*factor)), height = Math.max(1,Math.round(h*factor));
  const original = makeCanvas(width,height);
  const ctx = original.getContext('2d');
  ctx.drawImage(img,x,y,w,h,0,0,width,height);
  if (exclude) ctx.clearRect(...exclude);
  const data = ctx.getImageData(0,0,width,height), p = data.data;
  let left=width, right=-1, top=height, bottom=-1;
  for (let i=0;i<p.length;i+=4) {
    const min = Math.min(p[i],p[i+1],p[i+2]);
    const coverage = clamp(1-min/244,0,1);
    p[i+3] *= coverage;
    if (p[i+3] < 3) {p[i+3]=0;continue}
    for (let j=i;j<i+3;j++) {
      p[j] = box ? 14 : 12 + 243 * (p[j] - min) / (255 - min);
    }
    const px = i/4 % width, py = Math.floor(i/4/width);
    left=Math.min(left,px); top=Math.min(top,py);
    right=Math.max(right,px); bottom=Math.max(bottom,py);
  }
  if (right < left) {
    if (box) throw Error('Пустой эскиз');
    return {name,original,ink:original,canCut:false};
  }
  const ink = makeCanvas(right-left+1,bottom-top+1);
  ink.getContext('2d').putImageData(data,-left,-top);
  return {name,original:box ? null : original,ink,canCut:!box};
}

export {makeCanvas,loadImage,prepareDesign};
