import {calendarLabel} from './calendar-data.js?v=3';

export const MASTER_KEY='odin-alert-master-v1';
export const ALERT_MINUTE=60_000;
export const ALERT_LIFETIME=5*ALERT_MINUTE;
export const ALERT_SOUNDS={bell:'Campana clara',digital:'Alarma digital',triple:'Tres avisos',gentle:'Aviso suave'};
export const soundChoice=value=>Object.hasOwn(ALERT_SOUNDS,value)?value:'bell';
const soundLabels={
  ca:{bell:'Campana clara',digital:'Alarma digital',triple:'Tres avisos',gentle:'Avís suau'},
  en:{bell:'Clear bell',digital:'Digital alarm',triple:'Three chimes',gentle:'Gentle alert'},
};
const unnamedTitles={
  ca:{Alarma:'Alarma sense nom',Temporizador:'Temporitzador sense nom',Concentración:'Concentració sense nom','Cuenta atrás':'Compte enrere sense nom',Aviso:'Avís sense nom'},
  en:{Alarma:'Unnamed alarm',Temporizador:'Unnamed timer',Concentración:'Unnamed focus session','Cuenta atrás':'Unnamed countdown',Aviso:'Unnamed alert'},
};
const completionTitles={
  ca:{'Temporizador finalizado':'Temporitzador finalitzat','Concentración terminada':'Sessió de concentració acabada','Descanso terminado':'Descans acabat'},
  en:{'Temporizador finalizado':'Timer finished','Concentración terminada':'Focus session finished','Descanso terminado':'Break finished'},
};

export function alertSoundLabel(value,language='es'){
  const id=soundChoice(value);
  return soundLabels[language]?.[id]??ALERT_SOUNDS[id];
}

export function masterTitle(value,language='es'){
  const title=String(value?.title||'').trim(),source=String(value?.source||'Aviso').trim();
  if(!title||title.toLocaleLowerCase('es')===source.toLocaleLowerCase('es')){
    const labels=unnamedTitles[language];
    return labels&&Object.hasOwn(labels,source)?labels[source]:`${source} sin nombre`;
  }
  const completed=completionTitles[language];
  if((source==='Temporizador'||source==='Concentración')&&completed&&Object.hasOwn(completed,title))return completed[title];
  if(source==='Cuenta atrás'&&value.id?.startsWith('countdown:general:'))return calendarLabel(title,language);
  return title;
}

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
