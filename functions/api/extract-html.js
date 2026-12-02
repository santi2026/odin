// Public HTML relay. No database, cache, cookies or content logging.
const MAX_BYTES=2*1024*1024;
export function publicTarget(value){
  let url;try{url=new URL(value);}catch{throw Error('Introduce una URL válida.');}
  if(url.protocol!=='https:'||url.port||url.username||url.password)throw Error('Utiliza una URL HTTPS sin credenciales ni puertos especiales.');
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(!host.includes('.')||/^[\d.]+$/.test(host)||host.includes(':')||!host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||/(^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion|arpa|alt)$/.test(host))throw Error('Solo se permiten dominios públicos, no direcciones IP ni redes privadas.');
  url.hostname=host;url.hash='';return url;
}
// Supplemental per-instance traffic brakes, not an account-wide billing cap.
export function createTrafficBrake(now=Date.now){
  let minute=-1,minuteCount=0,day=-1,dayCount=0;const clients=new Map();
  return client=>{const time=now(),m=Math.floor(time/60000),d=Math.floor(time/86400000);if(m!==minute){minute=m;minuteCount=0;clients.clear();}if(d!==day){day=d;dayCount=0;}
    const count=clients.get(client)||0;if(count>=10||minuteCount>=100||dayCount>=10000)return false;
    clients.set(client,count+1);minuteCount++;dayCount++;return true;
  };
}
const trafficBrake=createTrafficBrake();
function reply(data,status=200){return Response.json(data,{status,headers:{'cache-control':'no-store','cdn-cache-control':'no-store','x-content-type-options':'nosniff'}});}
async function bounded(response,limit){
  if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw Error('La página supera el límite permitido.');}
  if(!response.body)return new Uint8Array();
  const reader=response.body.getReader(),parts=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('La página supera el límite permitido.');parts.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  const data=new Uint8Array(size);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length;}return data;
}
export function createHandler(fetchPage=fetch,timeoutMs=15000,allow=trafficBrake){return async function({request}){
  if(request.method!=='POST')return reply({error:'Utiliza POST.'},405);
  // Origin is a browser boundary, not authentication or a global rate limiter.
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Solicitud no permitida.'},403);
  if(!(request.headers.get('content-type')||'').startsWith('application/json'))return reply({error:'Se requiere JSON.'},415);
  if(!allow(request.headers.get('cf-connecting-ip')||'unknown'))return reply({error:'Límite de consultas alcanzado. Espera un minuto antes de volver a intentarlo.'},429);
  const abort=new AbortController(),cancel=()=>abort.abort();request.signal.addEventListener('abort',cancel,{once:true});if(request.signal.aborted)cancel();
  const timer=setTimeout(cancel,timeoutMs);
  try{
    const inputBytes=await bounded(request,4096);let input;try{input=JSON.parse(new TextDecoder().decode(inputBytes));}catch{throw Error('Solicitud no válida.');}
    let target=publicTarget(input.url),response;
    for(let redirects=0;redirects<=3;redirects++){
      response=await fetchPage(target.href,{method:'GET',redirect:'manual',signal:abort.signal,credentials:'omit',cache:'no-store',headers:{accept:'text/html,application/xhtml+xml','user-agent':'ODIN-Web-Extractor/1.0 (+https://odin.santiagosanz.info/preview-web-extractor/)'}});
      if(![301,302,303,307,308].includes(response.status))break;
      const location=response.headers.get('location');await response.body?.cancel();
      if(!location||redirects===3)throw Error('Redirección incompleta o demasiadas redirecciones.');
      target=publicTarget(new URL(location,target).href);
    }
    if(!response.ok){await response.body?.cancel();return reply({error:`La web respondió HTTP ${response.status}. Puede bloquear las consultas automáticas.`},502);}
    const type=response.headers.get('content-type')||'';
    if(!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)){await response.body?.cancel();throw Error('La dirección no devuelve HTML.');}
    const bytes=await bounded(response,MAX_BYTES),charset=/charset\s*=\s*["']?([^;"'\s]+)/i.exec(type)?.[1]||'utf-8';
    let decoder;try{decoder=new TextDecoder(charset);}catch{decoder=new TextDecoder();}
    const html=decoder.decode(bytes);if(new TextEncoder().encode(html).length>MAX_BYTES)throw Error('La página supera el límite permitido.');
    return reply({html,finalUrl:target.href,bytes:bytes.length});
  }catch(error){return reply({error:abort.signal.aborted?'Tiempo agotado o solicitud cancelada.':error.message||'No se pudo descargar la página.'},abort.signal.aborted?504:422);}
  finally{clearTimeout(timer);request.signal.removeEventListener('abort',cancel);}
};}
export const onRequest=createHandler();
