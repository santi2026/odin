import {domainName,lookupTarget,parseIP,formatIP,ipScope,inSubnet,rdapSummary} from '../../preview-ip/network-core.js';

const MAX_BYTES=1024*1024;
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','cdn-cache-control':'no-store','x-content-type-options':'nosniff'}});
export function trafficBrake(now=Date.now){let minute=-1,day=-1,total=0,daily=0;const clients=new Map();return client=>{const m=Math.floor(now()/60000),d=Math.floor(now()/86400000);if(day!==d){day=d;daily=0;}if(minute!==m){minute=m;total=0;clients.clear();}const count=clients.get(client)||0;if(count>=10||total>=100||daily>=10000)return false;clients.set(client,count+1);total++;daily++;return true;};}
const brake=trafficBrake();
async function readJSON(response){
  if(response.status===429)throw Error('Cuota temporal del proveedor alcanzada. Espera antes de volver a consultar.');
  if(!response.ok)throw Error(response.status===404?'No hay datos publicados para esta consulta. Para Whois utiliza el dominio registrado, sin www ni otros subdominios.':'El proveedor respondió HTTP '+response.status+'.');
  if(Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('La respuesta supera el límite de tamaño.');
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_BYTES)throw Error('La respuesta supera el límite de tamaño.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(size);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}return JSON.parse(new TextDecoder().decode(bytes));
}
export function rdapService(bootstrap,target){
  if(!Array.isArray(bootstrap.services))throw Error('El directorio RDAP no está disponible.');
  let best=null,score=-1;
  for(const [keys,urls]of bootstrap.services){for(const key of keys){let match=false,n=0;if(target.kind==='domain'){match=target.value===key||target.value.endsWith('.'+key);n=key.length;}else{match=inSubnet(target.ip,key);n=Number(key.split('/')[1]);}if(match&&n>score){const url=urls.find(u=>u.startsWith('https://'));if(url){best=url;score=n;}}}}
  if(!best)throw Error('No hay un servicio RDAP HTTPS publicado para este dominio o IP.');return best;
}
export function createNetworkHandler(fetcher=fetch,allow=brake){return async({request})=>{
  if(request.method!=='GET')return json({error:'Método no permitido.'},405);
  const url=new URL(request.url),action=url.searchParams.get('action'),input=url.searchParams.get('target')||'';
  if(!['dns','whois','geo'].includes(action)||!input||input.length>512)return json({error:'Consulta no válida.'},400);
  let target;try{target=action==='dns'?{kind:'domain',value:domainName(input)}:lookupTarget(input);if(target.kind==='ip'&&ipScope(target.ip)!=='Pública')throw Error('Las consultas externas admiten solo IP públicas. Para direcciones privadas utiliza Conversión o CIDR.');}catch(error){return json({error:error.message},400);}
  if(!allow(request.headers.get('cf-connecting-ip')||'unknown'))return json({error:'Límite temporal de ODÍN alcanzado. Espera un minuto.'},429);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  const options={signal:controller.signal,redirect:'manual',headers:{accept:'application/json'},cache:'no-store'};
  const get=async address=>readJSON(await fetcher(address,options));
  async function dns(host){
    const records=[],warnings=[];for(const type of ['A','AAAA']){const result=await get('https://dns.google/resolve?name='+encodeURIComponent(host)+'&type='+type+'&edns_client_subnet=0.0.0.0%2F0');if(result.Status!==0){if(result.Status===3)throw Error('El dominio no existe en DNS (NXDOMAIN).');throw Error('El resolvedor no pudo completar la consulta DNS (estado '+result.Status+').');}if(result.TC)warnings.push('Respuesta DNS truncada.');for(const r of result.Answer||[]){if(![1,28,5].includes(r.type))continue;records.push({name:r.name,type:({1:'A',28:'AAAA',5:'CNAME'})[r.type],value:r.data,ttl:r.TTL});}}
    return {records:records.filter((r,i,a)=>a.findIndex(x=>x.type===r.type&&x.name===r.name&&x.value===r.value)===i),warnings};
  }
  try{
    let data,source;
    if(action==='dns'){data=await dns(target.value);source='Google Public DNS';}
    if(action==='geo'){
      let candidates=[];if(target.kind==='domain'){const result=await dns(target.value);candidates=result.records.filter(r=>r.type==='A'||r.type==='AAAA').map(r=>r.value);if(!candidates.length)throw Error('El dominio no publica direcciones A ni AAAA.');}else candidates=[target.value];
      const selected=candidates.find(ip=>{try{return ipScope(ip)==='Pública';}catch{return false;}});if(!selected)throw Error('No se ha encontrado una dirección pública para localizar.');
      const result=await get('https://ipwho.is/'+encodeURIComponent(selected));if(result.success!==true)throw Error(result.message||'La ubicación no está disponible.');
      if(formatIP(parseIP(result.ip).value,parseIP(result.ip).version)!==formatIP(parseIP(selected).value,parseIP(selected).version))throw Error('La respuesta no corresponde a la IP solicitada.');
      data={ip:result.ip,addresses:candidates,country:result.country,region:result.region,city:result.city,latitude:result.latitude,longitude:result.longitude,isp:result.connection?.isp,org:result.connection?.org,asn:result.connection?.asn,timezone:result.timezone?.id};source='ipwho.is'+(target.kind==='domain'?' · resolución: Google Public DNS':'');
    }
    if(action==='whois'){
      const family=target.kind==='domain'?'dns':target.ip.version===4?'ipv4':'ipv6';
      const bootstrap=await get('https://data.iana.org/rdap/'+family+'.json');
      const base=rdapService(bootstrap,target),allowed=new Set(bootstrap.services.flatMap(s=>s[1]).filter(u=>u.startsWith('https://')).map(u=>new URL(u).origin));
      let address=new URL((target.kind==='domain'?'domain/':'ip/')+encodeURIComponent(target.value),base.endsWith('/')?base:base+'/'),raw;
      for(let i=0;i<4;i++){
        if(address.protocol!=='https:'||address.username||address.password||address.port||!allowed.has(address.origin))throw Error('El registro redirige a un destino ajeno al directorio oficial.');
        const response=await fetcher(address.href,{...options,headers:{accept:'application/rdap+json, application/json'}});
        if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await response.body?.cancel();if(!location)throw Error('Redirección RDAP sin destino.');address=new URL(location,address);continue;}
        raw=await readJSON(response);break;
      }
      if(!raw)throw Error('Demasiadas redirecciones del registro.');if(raw.errorCode)throw Error(raw.title||'No hay datos RDAP disponibles.');data={summary:rdapSummary(raw),raw,registry:address.origin};source='RDAP · directorio IANA · '+address.hostname;
    }
    return json({action,target:target.value,checkedAt:new Date().toISOString(),source,data});
  }catch(error){return json({error:controller.signal.aborted?'El servicio no respondió en 15 segundos.':error.message},controller.signal.aborted?504:502);}finally{clearTimeout(timer);}
};}
export const onRequest=createNetworkHandler();
