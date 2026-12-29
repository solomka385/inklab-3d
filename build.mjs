import {readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {occlusion} from './src/bake.mjs';

const read = path => readFileSync(path,'utf8');
const b64 = path => readFileSync(path).toString('base64');
const css = read('src/styles.css').replace(/assets\/fonts\/[\w-]+\.woff2/g,path=>'data:font/woff2;base64,'+b64(path));
const {outputFiles} = await build({entryPoints:['src/editor.js'],bundle:true,format:'iife',write:false,minify:true,target:'es2021'});
const data = {
  maleAO:await occlusion('assets/sculpts/male.glb'),
  femaleAO:await occlusion('assets/sculpts/female.glb'),
  male:b64('assets/sculpts/male.glb'),
  female:b64('assets/sculpts/female.glb'),
  flash:'data:image/png;base64,'+b64('assets/flash/sheet.png')
};
const js='window.inkMedia='+JSON.stringify(data)+';\n'+read('assets/flash/catalog.js')+'\n'+outputFiles[0].text;
const licenses = read('assets/fonts/OFL.txt')+'\n'+read('node_modules/three/LICENSE')+'\nBase mesh and morphs from MakeHuman Community (CC0).';
const html=read('src/studio.html.in')
  .replace('/* STYLE */',()=>css)
  .replace('/* CODE */',()=>js.replace(/<\/script/gi,'<\\/script'))
  .replace('<!-- FONT LICENSE -->',()=>'<\x21--\n'+licenses.replaceAll('--','—')+'\n-->');
writeFileSync('index.html',html);
console.log('InkLab 3D · '+(html.length/1e6).toFixed(1)+' MB');
if (process.argv.includes('--serve')) {
  const port=Number(process.env.PORT||5173);
  createServer((request,response)=>{
    if (!['/','/index.html','/src/template.html'].includes(request.url.split('?')[0])) return response.writeHead(404).end();
    response.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
  }).listen(port,'127.0.0.1',()=>console.log('InkLab · http://127.0.0.1:'+port));
}
