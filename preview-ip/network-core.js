// Pure address arithmetic, shared by the browser and the metadata endpoint.
export function parseIP(input) {
  let text=String(input).trim();
  if(text.startsWith('[')&&text.endsWith(']'))text=text.slice(1,-1);
  if(!text.includes(':')) {
    const parts=text.split('.');
    if(parts.length!==4||parts.some(p=>!/^(0|[1-9]\d{0,2})$/.test(p)||Number(p)>255))throw Error('Introduce una dirección IPv4 o IPv6 válida.');
    return {version:4,bits:32,value:parts.reduce((n,p)=>(n<<8n)|BigInt(p),0n)};
  }
  if(text.includes('.')) {
    const split=text.lastIndexOf(':'),tail=parseIP(text.slice(split+1));
    if(tail.version!==4)throw Error('IPv6 no válida.');
    text=text.slice(0,split+1)+(tail.value>>16n).toString(16)+':'+(tail.value&65535n).toString(16);
  }
  if(!/^[\da-f:]+$/i.test(text)||text.split('::').length>2)throw Error('IPv6 no válida.');
  const compressed=text.includes('::'),sides=text.split('::'),left=sides[0]?sides[0].split(':'):[],right=sides[1]?sides[1].split(':'):[];
  if([...left,...right].some(p=>!/^\w{1,4}$/.test(p))||(!compressed&&left.length!==8)||(compressed&&left.length+right.length>=8))throw Error('IPv6 no válida.');
  const groups=compressed?[...left,...Array(8-left.length-right.length).fill('0'),...right]:left;
  return {version:6,bits:128,value:groups.reduce((n,p)=>(n<<16n)|BigInt('0x'+p),0n)};
}
export function formatIP(value,version,expanded=false) {
  if(version===4)return [24n,16n,8n,0n].map(n=>Number((value>>n)&255n)).join('.');
  const groups=Array.from({length:8},(_,i)=>((value>>BigInt((7-i)*16))&65535n).toString(16));
  if(expanded)return groups.map(p=>p.padStart(4,'0')).join(':');
  let start=-1,length=1;
  for(let i=0;i<8;i++){if(groups[i]!=='0')continue;let j=i;while(j<8&&groups[j]==='0')j++;if(j-i>length){start=i;length=j-i;}i=j-1;}
  return start<0?groups.join(':'):groups.slice(0,start).join(':')+'::'+groups.slice(start+length).join(':');
}
export function cidr(input) {
  const pieces=String(input).trim().split('/');
  if(pieces.length!==2||!/^\d{1,3}$/.test(pieces[1]))throw Error('Escribe la dirección y el prefijo, por ejemplo 192.168.1.25/24 o 2001:db8::1/64.');
  const ip=parseIP(pieces[0]),prefix=Number(pieces[1]);
  if(prefix>ip.bits)throw Error(`El prefijo debe estar entre 0 y ${ip.bits}.`);
  const total=1n<<BigInt(ip.bits-prefix),all=(1n<<BigInt(ip.bits))-1n,mask=all^(total-1n),network=ip.value&mask,last=network+total-1n;
  const traditional=ip.version===4&&prefix<=30,usable=traditional?total-2n:total;
  const out=n=>formatIP(n,ip.version);
  return {version:ip.version,address:out(ip.value),prefix,network:out(network)+'/'+prefix,first:out(network),last:out(last),mask:out(mask),wildcard:ip.version===4?out(all^mask):null,total:total.toString(),usable:ip.version===4?usable.toString():null,firstHost:ip.version===4?out(network+(traditional?1n:0n)):null,lastHost:ip.version===4?out(last-(traditional?1n:0n)):null,broadcast:traditional?out(last):null,normalized:ip.value!==network};
}
export function ipv4ToIPv6(input) {
  const ip=parseIP(input);if(ip.version!==4)throw Error('Introduce una dirección IPv4.');
  const mapped=(65535n<<32n)|ip.value;
  return {ipv4:formatIP(ip.value,4),mapped:'::ffff:'+formatIP(ip.value,4),hex:formatIP(mapped,6),expanded:formatIP(mapped,6,true)};
}
export function inSubnet(ip,network) {
  const [address,prefix]=network.split('/'),net=parseIP(address),n=Number(prefix);
  return ip.version===net.version&&ip.value>>BigInt(ip.bits-n)===net.value>>BigInt(net.bits-n);
}
export function ipScope(input) {
  const ip=typeof input==='object'?input:parseIP(input);
  if(ip.version===6&&ip.value>>32n===65535n)return ipScope({version:4,bits:32,value:ip.value&0xffffffffn});
  const rules=ip.version===4?[
    ['0.0.0.0/8','No especificada / reservada'],['10.0.0.0/8','Privada'],['100.64.0.0/10','Red compartida (CGNAT)'],['127.0.0.0/8','Bucle local'],['169.254.0.0/16','Enlace local'],['172.16.0.0/12','Privada'],['192.168.0.0/16','Privada'],['192.0.0.0/24','Uso especial'],['192.0.2.0/24','Documentación'],['198.51.100.0/24','Documentación'],['203.0.113.0/24','Documentación'],['198.18.0.0/15','Pruebas de red'],['224.0.0.0/4','Multidifusión'],['240.0.0.0/4','Reservada']
  ]:[['::/128','No especificada'],['::1/128','Bucle local'],['fc00::/7','Privada'],['fe80::/10','Enlace local'],['ff00::/8','Multidifusión'],['2001:db8::/32','Documentación'],['3fff::/20','Documentación'],['2001::/23','Uso especial']];
  for(const [range,label]of rules)if(inSubnet(ip,range))return label;
  return ip.version===6&&!inSubnet(ip,'2000::/3')?'Uso especial':'Pública';
}
export function domainName(input) {
  const text=String(input).trim();let url;
  try{url=new URL(/^[a-z][a-z\d+.-]*:/i.test(text)?text:'https://'+text);}catch{throw Error('Introduce un dominio válido.');}
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||host.length>253||!host.includes('.')||/^[\d.]+$/.test(host)||!host.split('.').every(p=>/^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(p))||/(^|\.)(local|localhost|internal|lan|home|invalid|test|onion|arpa|alt)$/.test(host))throw Error('Introduce un dominio público, sin credenciales ni puertos especiales.');
  return host;
}
export function lookupTarget(input) {
  try{const ip=parseIP(input);return {kind:'ip',value:formatIP(ip.value,ip.version),ip};}catch{return {kind:'domain',value:domainName(input)};}
}
export function rdapSummary(data) {
  const registrar=(data.entities||[]).find(e=>e.roles?.includes('registrar'));
  const fn=registrar?.vcardArray?.[1]?.find(p=>p[0]==='fn')?.[3];
  return {name:data.ldhName||data.unicodeName||data.name||data.handle||'—',handle:data.handle||'—',registrar:typeof fn==='string'?fn:'No publicado',country:data.country||'No publicado',range:data.startAddress?data.startAddress+' — '+data.endAddress:null,status:data.status||[],nameservers:(data.nameservers||[]).map(n=>n.ldhName||n.unicodeName).filter(Boolean),events:(data.events||[]).map(e=>({action:e.eventAction,date:e.eventDate})),dnssec:typeof data.secureDNS?.delegationSigned==='boolean'?(data.secureDNS.delegationSigned?'Firmado':'No firmado'):'No publicado'};
}
