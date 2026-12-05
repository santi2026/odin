export function onRequestGet({request}) {
  const cf=request.cf||{},ip=request.headers.get('cf-connecting-ip')||'';
  return Response.json({ip,version:ip.includes(':')?'IPv6':'IPv4',city:cf.city||'',region:cf.region||'',country:cf.country||'',timezone:cf.timezone||'',asn:cf.asn||'',provider:cf.asOrganization||'',source:'Cloudflare'}, {headers:{'cache-control':'no-store','cdn-cache-control':'no-store','x-content-type-options':'nosniff'}});
}
