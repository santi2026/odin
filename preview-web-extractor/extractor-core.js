export const MAX_BYTES=2*1024*1024;
export const normalizeText=value=>String(value||'').replace(/\s+/g,' ').trim();
export function webURL(value,base=''){
  try{const u=base?new URL(value,base):new URL(value);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export function inputURL(value){const text=String(value||'').trim();const url=webURL(/^[\w+.-]+:/.test(text)?text:`https://${text}`);if(!url)throw new Error('Introduce una URL http o https válida, sin usuario ni contraseña.');return url;}
export function uniqueRows(rows,key='url'){const seen=new Set();return rows.filter(row=>{const value=typeof key==='function'?key(row):row[key];if(seen.has(value))return false;seen.add(value);return true;});}
export function csv(rows){const cell=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');}
export async function readLimited(response,limit=MAX_BYTES){
  if(Number(response.headers.get('content-length'))>limit)throw new Error('El archivo supera el límite permitido.');
  const reader=response.body?.getReader();if(!reader)throw new Error('El navegador no permite leer esta respuesta.');const chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw new Error('El archivo supera el límite permitido.');chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
function visibleText(root){
  const ignored=new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','SVG','IFRAME','OBJECT','HEAD']),blocks=new Set(['P','DIV','ARTICLE','SECTION','H1','H2','H3','H4','H5','H6','LI','TR','BR','PRE']);const parts=[];
  function walk(node){if(node.nodeType===3){parts.push(node.textContent);return;}if(node.nodeType!==1&&node.nodeType!==11)return;if(ignored.has(node.tagName)||node.hasAttribute?.('hidden')||node.getAttribute?.('aria-hidden')==='true')return;if(blocks.has(node.tagName))parts.push('\n');for(const child of node.childNodes)walk(child);if(blocks.has(node.tagName))parts.push('\n');}walk(root);return parts.join('').split('\n').map(normalizeText).filter(Boolean).join('\n');
}
export function tableRows(table){
  const grid=[];let truncated=false;
  const rows=[...table.querySelectorAll('tr')].filter(row=>row.closest('table')===table);
  if(rows.length>1000)truncated=true;
  for(const [r,row] of rows.slice(0,1000).entries()){
    grid[r]||=[];let column=0;
    for(const cell of [...row.children].filter(el=>['TH','TD'].includes(el.tagName))){while(column<100&&grid[r][column]!==undefined)column++;if(column>=100){truncated=true;break;}const rawSpan=Number(cell.getAttribute('colspan'))||1,rawHeight=Number(cell.getAttribute('rowspan'))||1,span=Math.max(1,Math.min(rawSpan,100-column)),height=Math.max(1,Math.min(rawHeight,1000-r));if(rawSpan>span||rawHeight>height)truncated=true;const value=normalizeText(cell.textContent);for(let y=0;y<height;y++){grid[r+y]||=[];for(let x=0;x<span;x++)grid[r+y][column+x]=(x===0&&y===0)?value:'';}column+=span;}
  }
  const width=Math.max(0,...grid.map(row=>row.length));return {rows:grid.map(row=>Array.from({length:width},(_,i)=>row[i]??'')),truncated};
}
export function analyzeHTML(source,base='',doc=globalThis.document){
  if(new TextEncoder().encode(source).length>MAX_BYTES)throw new Error('El HTML supera el límite de 2 MB.');
  if(!source.trim())throw new Error('Pega o abre un archivo HTML para analizarlo.');
  // Template contents remain inert: never attach imported markup to the live page.
  const template=doc.createElement('template');template.innerHTML=source;const root=template.content;
  const declaredBase=root.querySelector('base[href]')?.getAttribute('href');const effectiveBase=webURL(declaredBase||'',base)||webURL(base);
  const get=selector=>root.querySelector(selector),attr=(selector,name)=>get(selector)?.getAttribute(name)||'',text=selector=>normalizeText(get(selector)?.textContent);
  const metadata=[{field:'Título',value:text('title')},{field:'Descripción',value:attr('meta[name="description" i]','content')},{field:'Robots',value:attr('meta[name="robots" i]','content')},{field:'Canonical',value:attr('link[rel~="canonical" i]','href')?(webURL(attr('link[rel~="canonical" i]','href'),effectiveBase)||attr('link[rel~="canonical" i]','href')):''},{field:'Idioma',value:(source.match(/<html\b[^>]*\blang\s*=\s*["']([^"']*)["']/i)||[])[1]||''}];
  for(const meta of root.querySelectorAll('meta[property],meta[name]')){const name=meta.getAttribute('property')||meta.getAttribute('name');if(!['description','robots'].includes(name.toLowerCase()))metadata.push({field:name,value:meta.getAttribute('content')||''});}
  const structured=[...root.querySelectorAll('script[type="application/ld+json" i]')].map((node,index)=>{try{return {index:index+1,valid:true,value:JSON.parse(node.textContent)};}catch{return {index:index+1,valid:false,value:node.textContent};}});
  const links=[],images=[];const reference=value=>({url:webURL(value,effectiveBase)||String(value||'').trim(),resolved:Boolean(webURL(value,effectiveBase))});
  function addImage(value,node,origin){if(!value||/^(data:|blob:)/i.test(value))return;const ref=reference(value);images.push({...ref,alt:node?.getAttribute('alt')||'',width:node?.getAttribute('width')||'',height:node?.getAttribute('height')||'',origin});}
  function srcset(value,node){for(const candidate of String(value||'').split(',')){const url=candidate.trim().split(/\s+/)[0];if(url)addImage(url,node,'srcset');}}
  for(const node of root.querySelectorAll('img')){addImage(node.getAttribute('src')||node.getAttribute('data-src')||node.getAttribute('data-lazy-src'),node,'img');srcset(node.getAttribute('srcset')||node.getAttribute('data-srcset'),node);}
  for(const node of root.querySelectorAll('picture source[srcset]'))srcset(node.getAttribute('srcset'),node);
  for(const node of root.querySelectorAll('[style],style')){const style=node.tagName==='STYLE'?node.textContent:node.getAttribute('style');for(const match of style.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/gi))addImage(match[1],null,'CSS incluido');}
  for(const node of root.querySelectorAll('a[href],area[href],link[href],script[src],img[src],source[src]')){
    const raw=node.getAttribute('href')||node.getAttribute('src');if(!raw)continue;const ref=reference(raw),tag=node.tagName.toLowerCase();let scope='Sin resolver';if(ref.resolved&&effectiveBase)scope=new URL(ref.url).hostname===new URL(effectiveBase).hostname?'Interno':'Externo';
    const category=tag==='script'?'JS':tag==='img'||tag==='source'?'Imagen':tag==='link'&&/stylesheet/i.test(node.getAttribute('rel')||'')?'CSS':['a','area'].includes(tag)?'Página':'Otro';
    links.push({...ref,text:normalizeText(node.textContent),tag,category,scope,rel:node.getAttribute('rel')||'',target:node.getAttribute('target')||''});
  }
  const allText=visibleText(root),main=get('main')||get('article')||root,mainClone=main.cloneNode(true);
  for(const node of mainClone.querySelectorAll('nav,footer,header,aside,title,meta,link'))node.remove();
  const plainText=visibleText(mainClone),emailInput=allText+'\n'+[...root.querySelectorAll('a[href^="mailto:" i]')].map(node=>{try{return decodeURIComponent(node.getAttribute('href').slice(7).split('?')[0]);}catch{return '';}}).join('\n');
  const emails=uniqueRows((emailInput.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)||[]).map(email=>({email})),row=>row.email.toLowerCase());
  const headings=[...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(node=>({level:node.tagName,text:normalizeText(node.textContent)}));
  const tables=[...root.querySelectorAll('table')].slice(0,50).map((table,index)=>({name:normalizeText(table.querySelector('caption')?.textContent)||`Tabla ${index+1}`,...tableRows(table)}));
  return {base:effectiveBase,title:text('title'),metadata,structured,images,links,emails,headings,text:plainText,source,tables,tableLimit:root.querySelectorAll('table').length>50};
}
