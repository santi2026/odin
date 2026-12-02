// Limited public-site trial. No database, cache, cookies or content logging.
const HOSTS=new Set(['es.wikipedia.org','en.wikipedia.org','www.wikipedia.org','pages.github.com']);
const MAX_BYTES=2*1024*1024;
export function trialTarget(value){
  let url;try{url=new URL(value);}catch{throw Error('Introduce una URL válida.');}
  if(url.protocol!=='https:'||url.port||url.username||url.password||!HOSTS.has(url.hostname))throw Error('La prueba admite únicamente HTTPS de Wikipedia (es, en, www) y pages.github.com.');
  url.hash='';return url;
}
function reply(data,status=200){return Response.json(data,{status,headers:{'cache-control':'no-store','cdn-cache-control':'no-store','x-content-type-options':'nosniff'}});}
async function bounded(response,limit){
  if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw Error('La página supera el límite permitido.');}
  if(!response.body)return new Uint8Array();
  const reader=response.body.getReader(),parts=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('La página supera el límite permitido.');parts.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  const data=new Uint8Array(size);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length;}return data;
}
export function createHandler(fetchPage=fetch,timeoutMs=15000){return async function({request}){
  if(request.method!=='POST')return reply({error:'Utiliza POST.'},405);
  // Origin is a browser boundary, not authentication or a global rate limiter.
  if(request.headers.get('origin')!==new URL(request.url).origin)return reply({error:'Solicitud no permitida.'},403);
  if(!(request.headers.get('content-type')||'').startsWith('application/json'))return reply({error:'Se requiere JSON.'},415);
  const abort=new AbortController(),cancel=()=>abort.abort();request.signal.addEventListener('abort',cancel,{once:true});if(request.signal.aborted)cancel();
  const timer=setTimeout(cancel,timeoutMs);
  try{
    const inputBytes=await bounded(request,4096);let input;try{input=JSON.parse(new TextDecoder().decode(inputBytes));}catch{throw Error('Solicitud no válida.');}
    let target=trialTarget(input.url),response;
    for(let redirects=0;redirects<=3;redirects++){
      response=await fetchPage(target.href,{method:'GET',redirect:'manual',signal:abort.signal,credentials:'omit',cache:'no-store',headers:{accept:'text/html,application/xhtml+xml','user-agent':'ODIN-Web-Extractor/1.0 (+https://odin.santiagosanz.info/preview-web-extractor/)'}});
      if(![301,302,303,307,308].includes(response.status))break;
      const location=response.headers.get('location');await response.body?.cancel();
      if(!location||redirects===3)throw Error('Redirección incompleta o demasiadas redirecciones.');
      target=trialTarget(new URL(location,target).href);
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
