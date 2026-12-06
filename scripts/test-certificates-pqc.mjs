import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {classifyGroup,traceConnection} from '../preview-certificates/certificates-core.js';
import {PQ_GROUPS,probeGroups,assessPQC,negotiatedGroup} from '../experiments/certificates/pqc-probe.mjs';
for(const name of PQ_GROUPS)assert.equal(classifyGroup(name),'hybrid');
assert.equal(classifyGroup('MLKEM768'),'pq-kem');assert.equal(classifyGroup('X25519Kyber768Draft00'),'legacy-draft');
for(const name of ['X25519','secp256r1','prime256v1','secp384r1'])assert.equal(classifyGroup(name),'classical');
for(const name of [null,'TLS_AES_256_GCM_SHA384','ECDHE','ECDSA','RSA','256','future-group'])assert.equal(classifyGroup(name),'unknown');
const trace=traceConnection('h=odin.test\nip=1.2.3.4\nuag=private\ntls=TLSv1.3\nkex=X25519MLKEM768','odin.test');assert.equal(trace.classification,'hybrid');assert.equal(trace.ip,undefined);assert.equal(trace.uag,undefined);
assert.equal(traceConnection('h=odin.test\ntls=TLSv1.3','odin.test').classification,'unknown');assert.throws(()=>traceConnection('h=other.test\ntls=TLSv1.3','odin.test'));assert.throws(()=>traceConnection('<html>404</html>','odin.test'));
assert.equal(assessPQC('X25519MLKEM768').conclusion,'confirmed');assert.equal(assessPQC('X25519').conclusion,'unknown');assert.equal(assessPQC('X25519Kyber768Draft00').conclusion,'unknown');
assert.equal(assessPQC('X25519',[{status:'supported'}],true).conclusion,'confirmed');assert.equal(assessPQC(null,[{status:'unknown'}],true).conclusion,'unknown');assert.equal(assessPQC(null,[{status:'unavailable-local'}],true).conclusion,'unknown');assert.equal(assessPQC('X25519',[{status:'rejected'}],true).conclusion,'not-observed');
assert.equal(negotiatedGroup({getEphemeralKeyInfo:()=>({type:'TLSGroup',name:'X25519MLKEM768'})}),'X25519MLKEM768');assert.equal(negotiatedGroup({getEphemeralKeyInfo:()=>({})}),null);
const requests=[];
function connection(info,fail){return(options,done)=>{requests.push(options);const socket=new EventEmitter();socket.destroy=()=>{};socket.authorized=false;socket.getProtocol=()=>info.protocol||'TLSv1.3';socket.getEphemeralKeyInfo=()=>info.group?{name:info.group}:{};socket.getPeerCertificate=()=>({});queueMicrotask(()=>fail?socket.emit('error',Object.assign(Error('failure'),{code:fail})):done());return socket;};}
let results=await probeGroups('example.com',{address:'1.1.1.1'},{available:()=>true,connect:connection({})});assert.ok(results.every(p=>p.status==='supported'&&p.evidence==='single-offered-group'&&!p.trustedByNode));
assert.equal(requests.length,3);for(const r of requests){assert.equal(r.host,'1.1.1.1');assert.equal(r.servername,'example.com');assert.equal(r.minVersion,'TLSv1.3');assert.equal(r.maxVersion,'TLSv1.3');assert.ok(PQ_GROUPS.includes(r.ecdhCurve));}
results=await probeGroups('example.com',{address:'1.1.1.1'},{available:()=>false,connect:()=>{throw Error('No socket expected');}});assert.ok(results.every(p=>p.status==='unavailable-local'));
results=await probeGroups('example.com',{address:'1.1.1.1'},{available:()=>true,connect:connection({group:'X25519'})});assert.ok(results.every(p=>p.status==='unknown'));
results=await probeGroups('example.com',{address:'1.1.1.1'},{available:()=>true,connect:connection({},'ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE')});assert.ok(results.every(p=>p.status==='rejected'));
results=await probeGroups('example.com',{address:'1.1.1.1'},{available:()=>true,connect:connection({},'ECONNRESET')});assert.ok(results.every(p=>p.status==='unknown'));
const controller=new AbortController();controller.abort();await assert.rejects(probeGroups('example.com',{address:'1.1.1.1'},{signal:controller.signal}));
console.log('PQC: grupos, desconocidos, diagnóstico sin IP, oferta única TLS 1.3, SNI/IP fijada, capacidades, autenticación separada, fallos y cancelación correctos.');
