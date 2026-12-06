export function certificateHost(input){const value=String(input||'').trim();const url=new URL(/^[a-z][a-z\d+.-]*:/i.test(value)?value:`https://${value}`),host=url.hostname.toLowerCase().replace(/\.$/,'');if(url.protocol!=='https:'||url.port||url.username||url.password||!host.includes('.')||/^[\d.]+$/.test(host)||!host.split('.').every(x=>/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(x))||/(^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion|arpa|alt)$/.test(host))throw Error('Introduce un dominio público HTTPS, sin IP, credenciales ni puertos especiales.');return host;}
const text=value=>typeof value==='string'?value:'';
const dn=value=>value&&typeof value==='object'?Object.entries(value).map(([k,v])=>`${k}=${String(v)}`).join('\n'):text(value);
function matchName(host,name){name=String(name).toLowerCase();return name===host||name.startsWith('*.')&&host.endsWith(name.slice(1))&&host.split('.').length===name.split('.').length;}
export function classifyGroup(name){
  const group=String(name||'').toLowerCase();
  if(['x25519mlkem768','secp256r1mlkem768','secp384r1mlkem1024'].includes(group))return 'hybrid';
  if(['mlkem512','mlkem768','mlkem1024'].includes(group))return 'pq-kem';
  if(group==='x25519kyber768draft00')return 'legacy-draft';
  if(['x25519','x448','secp256r1','prime256v1','p-256','secp384r1','p-384','secp521r1','p-521','ffdhe2048','ffdhe3072','ffdhe4096','ffdhe6144','ffdhe8192'].includes(group))return 'classical';
  return 'unknown';
}
export function traceConnection(text,hostname){
  if(typeof text!=='string'||text.length>16384)throw Error('Diagnóstico de conexión no disponible.');
  const fields=Object.fromEntries(text.split(/\r?\n/).map(line=>{const i=line.indexOf('=');return i<0?[]:[line.slice(0,i),line.slice(i+1)];}).filter(row=>row.length===2));
  if(fields.h!==hostname||!/^TLSv1\.[23]$/.test(fields.tls||''))throw Error('El diagnóstico no describe una conexión HTTPS con este sitio.');
  return {hostname,tls:fields.tls,group:fields.kex||null,classification:classifyGroup(fields.kex)};
}
export function normalizeDomainee(payload,hostname,now=Date.now()){
  const data=payload?.data;if(payload?.ok!==true||!data||data.host?.toLowerCase()!==hostname)throw Error('El proveedor no devuelve un informe válido para este dominio.');
  const chain=Array.isArray(data.chain)&&data.chain.length?data.chain:[data];if(chain.length>12)throw Error('La cadena del proveedor supera el límite de certificados.');
  const certificates=chain.map((c,index)=>({subject:dn(c.subject),issuer:dn(c.issuer),ca:index?null:false,keyType:null,curve:null,bits:index===0&&Number.isFinite(data.pubkeyBits)?data.pubkeyBits:null,p256:null,validFrom:text(c.validFrom),validTo:text(c.validTo),serialNumber:text(c.serialNumber),fingerprint256:text(c.fingerprint256),subjectAltName:index===0&&Array.isArray(data.altNames)?data.altNames.filter(x=>typeof x==='string').join(', '):'',pem:null}));
  const expires=Date.parse(data.validTo);return {hostname,checkedAt:new Date(now).toISOString(),source:'Domainee',tls:text(data.protocol),cipher:text(data.cipher?.name),trustedByNode:null,trustedByProvider:data.authorized===true,hostnameMatches:Array.isArray(data.altNames)?data.altNames.some(name=>matchName(hostname,name)):null,validationError:data.authorized===true?null:text(data.authorizationError)||'El proveedor no confirma la confianza.',certificates,chromeP256:'not-checked',p256Authorities:[],daysRemaining:Number.isFinite(expires)?Math.floor((expires-now)/86400000):null,chainComplete:null,notice:'El proveedor no facilita las curvas de las autoridades; P-256 no evaluado.'};
}
