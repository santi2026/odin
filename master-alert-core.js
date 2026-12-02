export const MASTER_KEY='odin-alert-master-v1';
export const ALERT_MINUTE=60_000;
export const ALERT_LIFETIME=5*ALERT_MINUTE;
export const ALERT_SOUNDS={bell:'Campana clara',digital:'Alarma digital',triple:'Tres avisos',gentle:'Aviso suave'};
export const soundChoice=value=>Object.hasOwn(ALERT_SOUNDS,value)?value:'bell';
export function masterTitle(value){const title=String(value?.title||'').trim(),source=String(value?.source||'Aviso').trim();return !title||title.toLocaleLowerCase('es')===source.toLocaleLowerCase('es')?`${source} sin nombre`:title;}

export function activeMaster(value,now=Date.now()){
  if(!value||typeof value!=='object'||!['active','snoozed'].includes(value.status)||typeof value.id!=='string'||!Number.isFinite(value.dueAt)||!Number.isFinite(value.originalDueAt)||value.dueAt+ALERT_LIFETIME<=now)return null;
  return {...value,title:String(value.title||'Aviso').slice(0,200),source:String(value.source||'Aviso').slice(0,60),sound:soundChoice(value.sound),lastSoundSlot:Number.isInteger(value.lastSoundSlot)?Math.max(-1,Math.min(4,value.lastSoundSlot)):-1,displayOwner:typeof value.displayOwner==='string'?value.displayOwner:'',displayUntil:Number.isFinite(value.displayUntil)?value.displayUntil:0};
}
export function receiveMaster(current,event,now=Date.now()){
  const master=activeMaster(current,now);
  // There is no queue. Even during snooze, a pending master absorbs new events.
  if(master)return master;
  if(!event||typeof event.id!=='string'||!Number.isFinite(event.dueAt)||event.dueAt>now||now-event.dueAt>=ALERT_LIFETIME)return null;
  return {id:event.id,title:String(event.title||'Aviso').slice(0,200),source:String(event.source||'Aviso').slice(0,60),href:event.href||'',sound:soundChoice(event.sound),originalDueAt:event.dueAt,dueAt:event.dueAt,status:'active',lastSoundSlot:-1,displayOwner:'',displayUntil:0};
}
export function masterTiming(value,now=Date.now()){
  const master=activeMaster(value,now);
  if(!master)return null;
  if(master.dueAt>now)return {waiting:true,remaining:master.dueAt-now,slot:-1,nextSound:master.dueAt-now,expiresIn:master.dueAt+ALERT_LIFETIME-now};
  const slot=Math.min(4,Math.floor((now-master.dueAt)/ALERT_MINUTE));
  return {waiting:false,remaining:0,slot,nextSound:slot<4?master.dueAt+(slot+1)*ALERT_MINUTE-now:0,expiresIn:master.dueAt+ALERT_LIFETIME-now};
}
export function snoozeMaster(value,minutes,sound,now=Date.now()){
  const master=activeMaster(value,now),delay=Number(minutes);
  if(!master||!Number.isInteger(delay)||delay<5||delay>30)return master;
  return {...master,status:'snoozed',sound:soundChoice(sound),dueAt:now+delay*ALERT_MINUTE,lastSoundSlot:-1,displayOwner:'',displayUntil:0};
}
