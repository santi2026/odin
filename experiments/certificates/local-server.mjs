import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {capabilities} from './pqc-probe.mjs';
import {inspectList} from './probe-core.mjs';
const root=fileURLToPath(new URL('../../dist/',import.meta.url));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.ico':'image/x-icon','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
export function createLocalServer(scan=inspectList){let busy=false,enabled=false,active=null;return createServer(async(req,res)=>{
  const send=(status,value)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value));};
  const expected=`127.0.0.1:${req.socket.localPort}`;
  if(req.headers.host!==expected){send(403,{error:'Acceso local no permitido.'});return;}
  const url=new URL(req.url,'http://'+expected);
  if(url.pathname==='/api/certificates-local'){
    if(req.method==='GET'){send(200,{engine:'odin-local-certificates',version:1,enabled,runtime:capabilities()});return;}
    if(req.method!=='POST'){send(405,{error:'Método no permitido.'});return;}
    if(req.headers.origin!=='http://'+expected||!(req.headers['content-type']||'').startsWith('application/json')){send(403,{error:'Solicitud local no permitida.'});return;}
    const action=url.searchParams.get('action');
    if(action==='activate'||action==='deactivate'){enabled=action==='activate';if(!enabled)active?.abort();send(200,{engine:'odin-local-certificates',version:1,enabled});return;}
    if(!enabled){send(409,{error:'El motor está desactivado. Pulsa Activar motor.'});return;}
    if(busy){send(429,{error:'Hay un análisis en curso. Espera a que termine.'});return;}
    busy=true;const abort=new AbortController();active=abort;res.once('close',()=>{if(!res.writableEnded)abort.abort();});
    try{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>8192)throw Error('Entrada demasiado grande.');chunks.push(chunk);}const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!Array.isArray(input.hosts)||!input.hosts.length||input.hosts.length>10||input.hosts.some(h=>typeof h!=='string'||h.length>2048))throw Error('Introduce entre 1 y 10 dominios.');
      const report=await scan(input.hosts,{signal:abort.signal,pqc:input.pqc===true});if(!res.destroyed)send(200,report);
    }catch(error){if(!res.destroyed)send(422,{error:error.message});}finally{busy=false;active=null;}return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){send(405,{error:'Método no permitido.'});return;}
  try{const pathname=url.pathname==='/preview-certificates/'?'/preview-certificates/local.html':decodeURIComponent(url.pathname);if(pathname.split('/').some(part=>part.startsWith('.')))throw Error();const path=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));if(!path.startsWith(root+sep)&&!path.startsWith(root.replace(/[\\/]$/,'')+sep))throw Error();const data=await readFile(path);res.writeHead(200,{'content-type':types[extname(path)]||'application/octet-stream','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);}catch{send(404,{error:'Página no encontrada.'});}
});}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){const server=createLocalServer();server.listen(4178,'127.0.0.1',()=>console.log('Certificados web: http://127.0.0.1:4178/preview-certificates/'));server.on('error',error=>{console.error(error.message);process.exitCode=1;});}
