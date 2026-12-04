import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createLocalServer} from '../experiments/certificates/local-server.mjs';
const server=createLocalServer(async hosts=>({version:1,results:hosts.map(hostname=>({hostname}))}));await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
try{let r=await fetch(base+'/api/certificates-local');const health=await r.json();assert.equal(health.engine,'odin-local-certificates');assert.equal(health.enabled,false);
r=await fetch(base+'/api/certificates-local',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({hosts:['www.google.es']})});assert.equal(r.status,409);
r=await fetch(base+'/api/certificates-local?action=activate',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'});assert.equal((await r.json()).enabled,true);
r=await fetch(base+'/api/certificates-local',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({hosts:['www.google.es']})});assert.equal(r.status,200);assert.equal((await r.json()).results[0].hostname,'www.google.es');
r=await fetch(base+'/api/certificates-local',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'});assert.equal(r.status,403);
r=await fetch(base+'/api/certificates-local',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({hosts:Array(11).fill('example.com')})});assert.equal(r.status,422);
const rejectedHost=await new Promise((resolve,reject)=>{const req=request(base+'/api/certificates-local',{headers:{host:'evil.test'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});assert.equal(rejectedHost,403);
r=await fetch(base+'/.git/config');assert.equal(r.status,404);
r=await fetch(base+'/api/certificates-local',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:' '.repeat(9000)});assert.equal(r.status,422);
r=await fetch(base+'/api/certificates-local?action=deactivate',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:'{}'});assert.equal((await r.json()).enabled,false);
console.log('Servicio local: lectura, análisis, Origin/Host, lotes, rutas privadas y tamaño correctos.');
}finally{await new Promise(r=>server.close(r));}
