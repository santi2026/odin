import {negotiatedGroup,probeGroups,assessPQC,capabilities} from './pqc-probe.mjs';
import tls from 'node:tls';
import dns from 'node:dns/promises';
import {isIP} from 'node:net';
import {X509Certificate} from 'node:crypto';

export function hostnameFromInput(input){
  const url=new URL(/^[a-z][a-z\d+.-]*:/i.test(input)?input:`https://${input}`);
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(url.protocol!=='https:'||url.port||url.username||url.password||isIP(host)||!host.includes('.')||!host.split('.').every(x=>/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(x))||/(^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion|arpa|alt)$/.test(host))throw Error('Introduce un dominio público HTTPS, sin IP, credenciales ni puertos especiales.');
  return host;
}
export function isPublicIP(address){
  const family=isIP(address);
  if(family===4){const [a,b,c]=address.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||b===88&&c===99))||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113));}
  // Conservatively accept only global unicast, excluding special-purpose ranges.
  if(family===6){const first=parseInt(address.split(':')[0],16);return first>=0x2000&&first<=0x3fff&&!/^2001:(?:0*:|db8:|[12]:|10:|20:)/i.test(address)&&!/^2002:/i.test(address)&&!/^3fff:/i.test(address);}
  return false;
}
export function describeCertificate(raw){
  const x=new X509Certificate(raw),key=x.publicKey,details=key.asymmetricKeyDetails||{};
  return {subject:x.subject,issuer:x.issuer,ca:x.ca,keyType:key.asymmetricKeyType,curve:details.namedCurve||null,bits:details.modulusLength||null,p256:key.asymmetricKeyType==='ec'&&['prime256v1','secp256r1','P-256'].includes(details.namedCurve),validFrom:new Date(x.validFrom).toISOString(),validTo:new Date(x.validTo).toISOString(),serialNumber:x.serialNumber,fingerprint256:x.fingerprint256,subjectAltName:x.subjectAltName||'',pem:x.toString()};
}
export function assessChain(certificates,complete,now=Date.now()){
  const leaf=certificates[0],impacted=certificates.slice(1).filter(c=>c.ca&&c.p256);
  return {leafP256:Boolean(leaf?.p256),p256Authorities:impacted.map(c=>c.subject),chromeP256:impacted.length?'observed-p256-ca':complete?'no-p256-ca-observed':'incomplete-chain',daysRemaining:leaf?Math.floor((Date.parse(leaf.validTo)-now)/86400000):null,chainComplete:complete};
}
export async function inspectHost(input,{timeout=8000,lookup=dns.lookup,connect=tls.connect,signal,pqc=false}={}){
  signal?.throwIfAborted();const hostname=hostnameFromInput(input),checkedAt=new Date().toISOString();
  // Resolve once, reject private answers and connect to a pinned IP. SNI remains the hostname.
  let dnsTimer,answers;try{answers=await Promise.race([lookup(hostname,{all:true}),new Promise((_,reject)=>{dnsTimer=setTimeout(()=>reject(Error('Tiempo agotado al resolver el dominio.')),timeout);})]);}finally{clearTimeout(dnsTimer);}
  signal?.throwIfAborted();if(!answers.length||answers.some(a=>!isPublicIP(a.address)))throw Error('El dominio no resuelve exclusivamente a direcciones públicas.');
  const selected=answers.find(a=>a.family===4)||answers[0];
  const result=await new Promise((resolve,reject)=>{
    let socket;const cancel=()=>socket?.destroy(Error('Análisis cancelado.'));signal?.addEventListener('abort',cancel,{once:true});const timer=setTimeout(()=>socket?socket.destroy(Error('Tiempo agotado en la conexión TLS.')):reject(Error('Tiempo agotado.')),timeout);
    try{socket=connect({host:selected.address,port:443,servername:hostname,rejectUnauthorized:false},()=>{
      try{const certificates=[],seen=new Set();let peer=socket.getPeerCertificate(true),complete=false;
        while(peer?.raw){if(certificates.length>=12)break;const x=new X509Certificate(peer.raw);if(seen.has(x.fingerprint256))break;seen.add(x.fingerprint256);certificates.push(describeCertificate(peer.raw));
          if(x.subject===x.issuer&&x.verify(x.publicKey)){complete=true;break;}peer=peer.issuerCertificate;}
        if(!certificates.length)throw Error('El servidor no ha proporcionado un certificado.');
        const leaf=new X509Certificate(certificates[0].pem),hostnameMatches=Boolean(leaf.checkHost(hostname));
        resolve({hostname,checkedAt,ip:selected.address,negotiatedGroup:negotiatedGroup(socket),tls:socket.getProtocol(),cipher:socket.getCipher()?.name,trustedByNode:Boolean(socket.authorized),validationError:socket.authorized?null:String(socket.authorizationError||'No validado'),hostnameMatches,certificates,...assessChain(certificates,complete)});
      }catch(error){reject(error);}finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);socket.destroy();}
    });socket.on('error',error=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(error);});}
    catch(error){clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(error);}
  });
  const probes=pqc?await probeGroups(hostname,selected,{connect,timeout,signal}):[];
  return {...result,pqc:assessPQC(result.negotiatedGroup,probes,pqc)};
}
export async function inspectList(inputs,options){
  const hosts=[...new Set(inputs.map(hostnameFromInput))];if(hosts.length>10)throw Error('Máximo 10 dominios distintos por consulta.');
  const results=[];for(const hostname of hosts){options?.signal?.throwIfAborted();try{results.push(await inspectHost(hostname,options));}catch(error){results.push({hostname,checkedAt:new Date().toISOString(),error:error.message,chromeP256:'not-checked'});}}
  return {version:1,engine:'node-tls',runtime:capabilities(),checkedAt:new Date().toISOString(),notice:'Instantánea de la conexión observada. La cadena puede variar entre clientes y cambiar al renovar. No es una certificación de compatibilidad con Chrome ni una auditoría completa. PQC describe solo el intercambio observado; no certifica la autenticación ni el servidor de origen.',results};
}
