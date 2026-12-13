import assert from 'node:assert/strict';import{readFile,mkdtemp,mkdir,writeFile,rm}from'node:fs/promises';import{tmpdir}from'node:os';import{resolve,dirname,join,sep}from'node:path';import{pathToFileURL}from'node:url';
import {runInNewContext} from 'node:vm';
const bytes=await readFile('dist/preview-certificates/motor-local-certificados.zip'),files=new Map();let offset=0;
while(bytes.readUInt32LE(offset)===0x04034b50){assert.equal(bytes.readUInt16LE(offset+8),0);const size=bytes.readUInt32LE(offset+18),nameSize=bytes.readUInt16LE(offset+26),extra=bytes.readUInt16LE(offset+28),name=bytes.subarray(offset+30,offset+30+nameSize).toString('utf8'),start=offset+30+nameSize+extra;assert.ok(!name.includes('..'));files.set(name,bytes.subarray(start,start+size));offset=start+size;}
for(const name of ['motor/probe-core.mjs','motor/pqc-probe.mjs','motor/local-server.mjs','Iniciar motor.cmd','LEEME.txt','LLEGEIX-ME.txt','README.txt','web/language.js','web/theme.js','web/theme.css','web/theme-light/preview-certificates.css','web/preview-certificates/local-preferences.js','web/preview-certificates/local.html','web/preview-certificates/certificates-core.js','web/preview-web-extractor/extractor-core.js'])assert.ok(files.has(name),name);
assert.match(files.get('Iniciar motor.cmd').toString(),/motor\/local-server\.mjs/);
const html=files.get('web/preview-certificates/local.html').toString();
for(const absent of ['cert-tab-online','cert-tab-external','cert-tab-local','Consulta online','Catálogo','Administración','Abrir versión local','global-timer.js','time-center.js','Domainee','motor-local-certificados.zip'])assert.ok(!html.includes(absent),absent);
for(const present of ['data-certificates-mode="local"','cert-activate','cert-deactivate','cert-form','cert-results','Cómo interpretar los resultados','id="cert-pqc"','id="cert-runtime"','id="cert-language"','id="cert-theme"','Local certificate analyser','Analitzador local de certificats'])assert.ok(html.includes(present),present);
assert.ok(html.indexOf('local-preferences.js')<html.indexOf('/theme.js'));
assert.match(files.get('web/preview-certificates/certificates.js').toString(),/Lookup complete/);
assert.match(files.get('web/preview-certificates/certificates.js').toString(),/Consulta acabada/);
assert.ok(![...files.keys()].some(name=>/preview-home|time-center|global-timer|account|profile/.test(name)));
const preferences = files.get('web/preview-certificates/local-preferences.js').toString();
const languageKey = 'odin-language-v1', appearanceKey = 'odin-appearance-v1';
const saved = new Map([[languageKey,'en'],[appearanceKey,'{"mode":"dark"}']]);
let replacedUrl;
function openWith(hash) {
  const documentElement = {lang:saved.get(languageKey)};
  runInNewContext(preferences,{
    document:{documentElement},
    location:{hash,pathname:'/preview-certificates/',search:'?mode=local'},
    localStorage:{setItem:(key,value)=>saved.set(key,value)},
    history:{replaceState:(_state,_title,url)=>{replacedUrl=url;}},
  });
  return documentElement.lang;
}
assert.equal(openWith('#preferencias=ca,auto'),'ca');
assert.equal(saved.get(languageKey),'ca');
assert.deepEqual(JSON.parse(saved.get(appearanceKey)),{mode:'auto'});
assert.equal(replacedUrl,'/preview-certificates/?mode=local');
assert.equal(openWith('#preferencias=xx,light'),'ca');
assert.equal(openWith('#contenido'),'ca');
assert.equal(openWith(''),'ca');
assert.deepEqual(JSON.parse(saved.get(appearanceKey)),{mode:'auto'});
const publicHTML=await readFile('dist/preview-certificates/index.html','utf8');const advanced=publicHTML.split('<section id="cert-local"')[1].split('<!-- analyzer:start -->')[0];
assert.equal(advanced.match(/data-cert-open-local/g)?.length,2);
for(const absent of ['id="cert-activate"','id="cert-deactivate"','id="cert-form"','id="cert-results"','Cómo interpretar los resultados'])assert.ok(!advanced.includes(absent),absent);
assert.ok(advanced.includes('Descarga el motor local'));assert.ok(publicHTML.includes('id="cert-tab-external"'));assert.ok(publicHTML.includes('id="cert-browser-check"'));assert.ok(!html.includes('id="cert-browser-check"'));assert.ok(publicHTML.includes('id="cert-workspace"'));
const temp=await mkdtemp(join(tmpdir(),'odin-certificates-package-'));let server;
try{for(const[name,content]of files){const path=resolve(temp,name);assert.ok(path.startsWith(resolve(temp)+sep));await mkdir(dirname(path),{recursive:true});await writeFile(path,content);}
const mod=await import(pathToFileURL(resolve(temp,'motor/local-server.mjs')).href);server=mod.createLocalServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const response=await fetch(base+'/preview-certificates/');assert.equal(response.status,200);assert.ok((await response.text()).includes('data-certificates-mode="local"'));const home=await fetch(base+'/preview-home/');assert.equal(home.status,404);const language=await fetch(base+'/language.js');assert.equal(language.status,200);const health=await(await fetch(base+'/api/certificates-local')).json();assert.equal(health.enabled,false);
console.log('ZIP independiente: rutas, código publicado, lanzador, motor apagado y pantalla correctos.');
}finally{if(server)await new Promise(r=>server.close(r));if(resolve(temp).startsWith(resolve(tmpdir())+sep))await rm(temp,{recursive:true,force:true});}
