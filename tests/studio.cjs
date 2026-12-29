// Run with Playwright available on NODE_PATH. Supply CHROMIUM if using a system build.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const out=process.env.QA_DIR;
const url=pathToFileURL(path.resolve('src/template.html')).href;
const options={executablePath:process.env.CHROMIUM || undefined,args:['--enable-unsafe-swiftshader']};
(async()=>{
const browser=await chromium.launch(options);
try {
  const page=await browser.newPage({viewport:{width:1366,height:840}});
  const failures=[];
  page.on('pageerror',err=>failures.push(err.message));
  page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,200))});
  page.setDefaultTimeout(25000);
  const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
  const click=async selector=>{await page.locator(selector).click();await wait()};
  const shot=async n=>{if(out) await page.screenshot({path:path.join(out,'3d-'+n+'.png')})};
  const angle=async yaw=>{
    await page.locator('#orbit').evaluate((slider,val)=>{
      slider.value=val;
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      slider.dispatchEvent(new Event('change',{bubbles:true}));
    },yaw);
    await wait();
  };
  const drag=async(x,y,dx,dy)=>{
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();
    await wait();
  };
  const snap=()=>page.evaluate(()=>{
    const c=document.querySelector('#preview');
    window.lastShot=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  });
  const difference=()=>page.evaluate(()=>{
    const c=document.querySelector('#preview'),p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let count=0,x=0,y=0;
    for(let i=0;i<p.length;i+=4) if(Math.abs(p[i]-window.lastShot[i])>8){
      count++;x+=i/4%c.width;y+=Math.floor(i/4/c.width);
    }
    return {count,x:x/count,y:y/count};
  });
  const ink=async()=>{
    await snap();await click('#compare');const diff=await difference();await click('#compare');return diff;
  };
  await page.goto(url);
  await page.waitForSelector('#collection .tile');await wait();
  assert.ok(page.url().endsWith('index.html'));
  assert.equal(await page.locator('#collection button').count(),12);
  await shot('main');
  const box=await page.locator('#preview').boundingBox();
  const firstYaw=Number(await page.locator('#orbit').inputValue());
  for(const gender of ['male','female']){
    await click('#'+gender);
    await angle(firstYaw);
    await shot(gender+'-start');
    const on=await ink();
    assert.ok(on.count>500);
    await snap();
    for(let n=1;n<=8;n++){
      await angle((firstYaw+45*n)%360);
      if(n===4){
        assert.ok((await difference()).count>10000);
        await shot(gender+'-opposite');
      }
    }
    const after=await difference();
    assert.equal(after.count,0);
    await angle((firstYaw+180)%360);
    const off=await ink();
    assert.ok(off.count<on.count*.01);
    console.log(gender,'front ink pixels',on.count,'opposite ink pixels',off.count,'full turn mismatched pixels',after.count);
    await angle(firstYaw);
  }
  await click('#male');
  const on=await ink();
  await drag(box.x+on.x,box.y+on.y,3,44);
  assert.equal(await page.locator('#azimuth').innerText(),firstYaw+'°');
  const moved=await ink();
  console.log('tattoo moved in pixels',Math.round(moved.y-on.y));
  assert.ok(moved.y>on.y+25);
  await drag(box.x+115,box.y+155,150,13);
  assert.notEqual(await page.locator('#azimuth').innerText(),firstYaw+'°');
  await click('#undo');await click('#redo');await click('#reset');
  await click('#add');await click('.tile:nth-child(2)');
  assert.equal(await page.locator('#layers button').count(),2);
  await shot('two');
  await click('#remove');
  assert.equal(await page.locator('#layers button').count(),1);
  await click('#undo');assert.equal(await page.locator('#layers button').count(),2);
  await click('#redo');
  const sample={name:'Мой рисунок.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="white"/><circle cx="150" cy="150" r="115" fill="red"/><circle cx="150" cy="150" r="85" fill="black"/><circle cx="150" cy="150" r="45" fill="white"/></svg>')};
  await page.locator('#file').setInputFiles(sample);
  await page.waitForSelector('#own button');
  await click('#cut');await click('#cut');
  for(const fmt of ['png','jpeg','webp']) {
    const buffer=Buffer.from(await page.evaluate(fmt=>document.querySelector('#thumb-female').toDataURL('image/'+fmt).split(',')[1],fmt),'base64');
    await page.locator('#file').setInputFiles({name:'try.'+fmt,mimeType:'image/'+fmt,buffer});
    await page.waitForTimeout(140);
  }
  assert.equal(await page.locator('#own button').count(),4);
  await click('#collectionTab');await click('#collection .tile:first-child');
  await click('#flipX');await click('#flipY');await click('#reset');
  await click('#tones button:nth-child(3)');
  await click('#place');
  await page.mouse.click(box.x+box.width*.5,box.y+box.height*.52);
  await wait();await click('#locate');await shot('place');
  await click('#zoom');await shot('fit');await click('#zoom');
  await click('#plus');await click('#minus');await click('#expand');await click('#expand');
  await click('#help');await click('#close');
  for(const gender of ['male','female']){
    await click('#'+gender);
    for(const key of ['shoulder','forearm','back','blade','chest','waist','thigh','calf','neck']){
      await click('#zone');await click('[data-zone='+key+']');
      const pixels=(await ink()).count;
      console.log(gender,key,pixels);
      if(pixels<70)failures.push('Invisible preset: '+gender+' '+key);
      if(out) await page.locator('#stage').screenshot({path:path.join(out,'3d-'+gender+'-'+key+'.png')});
    }
  }
  await click('#zone');await click('[data-zone=shoulder]');
  const [download]=await Promise.all([page.waitForEvent('download'),click('#save')]);
  const bytes=fs.readFileSync(await download.path());
  assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
  console.log('PNG',bytes.readUInt32BE(16),bytes.readUInt32BE(20));
  await page.setViewportSize({width:390,height:844});await page.reload();await page.waitForSelector('.tile');
  await shot('mobile');
  for(const panel of ['model','tattoo']){await click('[data-panel='+panel+']');await shot('mobile-'+panel)}
  await page.setViewportSize({width:1280,height:720});
  await page.addInitScript(()=>{
    const create=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){return name==='webgl2'?null:create.call(this,name,...args)};
  });
  await page.reload();await page.waitForSelector('.tile');await wait();
  assert.equal(await page.locator('#stage').getAttribute('data-renderer'),'software');
  await shot('software');
  assert.ok((await ink()).count>200);
  await angle((firstYaw+180)%360);assert.ok((await ink()).count<100);
  await angle(firstYaw);
  assert.deepEqual(failures,[]);
  console.log('PASS');
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
