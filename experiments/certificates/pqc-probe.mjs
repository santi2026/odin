import tls from 'node:tls';
import {X509Certificate} from 'node:crypto';
import {classifyGroup} from '../../preview-certificates/certificates-core.js';

export const PQ_GROUPS=['X25519MLKEM768','SecP256r1MLKEM768','SecP384r1MLKEM1024'];
export function groupAvailable(group){try{tls.createSecureContext({ecdhCurve:group,minVersion:'TLSv1.3',maxVersion:'TLSv1.3'});return true;}catch{return false;}}
export function capabilities(){return {node:process.version,openssl:process.versions.openssl,groups:PQ_GROUPS.map(group=>({group,available:groupAvailable(group)}))};}
export function negotiatedGroup(socket){try{return socket.getEphemeralKeyInfo?.()?.name||null;}catch{return null;}}
export function assessPQC(group,probes=[],requested=false){
  const classification=classifyGroup(group),confirmed=['hybrid','pq-kem'].includes(classification)||probes.some(p=>p.status==='supported');
  return {defaultGroup:group||null,defaultClassification:classification,requested,probes,conclusion:confirmed?'confirmed':probes.some(p=>p.status==='rejected')?'not-observed':'unknown'};
}
export async function probeGroups(hostname,selected,{connect=tls.connect,available=groupAvailable,timeout=8000,signal}={}){
  const results=[];
  for(const group of PQ_GROUPS){
    signal?.throwIfAborted();if(!available(group)){results.push({group,status:'unavailable-local',error:'El OpenSSL integrado en este Node no admite este grupo.'});continue;}
    const result=await new Promise(resolve=>{
      let socket,settled=false;const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);socket?.destroy();resolve({group,...value});};
      const cancel=()=>finish({status:'unknown',error:'Consulta cancelada.'});
      const timer=setTimeout(()=>finish({status:'unknown',error:'Tiempo agotado durante esta prueba.'}),timeout);
      signal?.addEventListener('abort',cancel,{once:true});
      try{socket=connect({host:selected.address,port:443,servername:hostname,rejectUnauthorized:false,minVersion:'TLSv1.3',maxVersion:'TLSv1.3',ecdhCurve:group},()=>{
        try{const observed=negotiatedGroup(socket),protocol=socket.getProtocol(),peer=socket.getPeerCertificate(),certificate=peer?.raw?new X509Certificate(peer.raw):null;
          const supported=protocol==='TLSv1.3'&&(!observed||observed.toLowerCase()===group.toLowerCase());
          finish({status:supported?'supported':'unknown',negotiatedGroup:observed,tls:protocol,evidence:observed?'reported-group':'single-offered-group',trustedByNode:Boolean(socket.authorized),hostnameMatches:certificate?Boolean(certificate.checkHost(hostname)):null,fingerprint256:certificate?.fingerprint256||null,error:supported?null:'La negociación no confirma el único grupo ofrecido.'});
        }catch(error){finish({status:'unknown',error:error.message});}
      });socket.on('error',error=>finish({status:/SSL.*(?:ALERT_HANDSHAKE_FAILURE|ALERT_PROTOCOL_VERSION|NO_SUITABLE_KEY_SHARE|NO_SHARED_CIPHER)/.test(error.code||'')?'rejected':'unknown',code:error.code||null,error:String(error.message).slice(0,500)}));}
      catch(error){finish({status:'unknown',error:String(error.message).slice(0,500)});}
    });results.push(result);
  }
  signal?.throwIfAborted();return results;
}
