import {liveStorage as localStorage} from './profile-store.js?v=2';
import {nextOccurrence,readCountdownState,writeCountdownState} from '/countdown-data.js?v=2&profiles=2';
import {dueGeneralEvents,isGeneralEventEnabled} from '/countdown-general.js?v=1&profiles=2';
import {runMasterCycle,submitMasterAlert,withMasterLock,previewMasterSound} from './master-alert.js?v=4&profiles=2';

const TIMER_KEY='odin-timer-v1',ALARMS_KEY='odin-alarms-v1',FOCUS_KEY='odin-focus-v1';
const read=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
function save(key,value,event){localStorage.setItem(key,JSON.stringify(value));window.dispatchEvent(new Event(event));}
function nextAlarmOccurrence(alarm,from=Date.now()){
  const [hour,minute]=(alarm.time||'00:00').split(':').map(Number),start=new Date(from);
  for(let add=0;add<8;add++){const candidate=new Date(start);candidate.setDate(start.getDate()+add);candidate.setHours(hour,minute,0,0);if(candidate.getTime()>from&&(!alarm.days?.length||alarm.days.includes(candidate.getDay())))return candidate.getTime();}
  return 0;
}
function checkGlobalTimer(){
  const state=read(TIMER_KEY),timer=state?.timer;
  if(!timer?.running||!timer.endAt||timer.endAt>Date.now())return [];
  const dueAt=timer.endAt;timer.running=false;timer.remaining=0;timer.completedAway=true;
  save(TIMER_KEY,state,'odin:timer-updated');
  return state.settings?.soundEnabled===false?[]:[{id:`timer:${dueAt}`,dueAt,source:'Temporizador',title:'Temporizador finalizado',href:'/preview-timer/',sound:state.settings?.soundChoice||'bell'}];
}
function checkGlobalAlarms(){
  const state=read(ALARMS_KEY),events=[];let changed=false;
  for(const alarm of state?.alarms||[]){
    if(!alarm.enabled||!alarm.nextAt||alarm.nextAt>Date.now()||alarm.notifiedAt===alarm.nextAt)continue;
    const dueAt=alarm.nextAt;alarm.notifiedAt=dueAt;
    if(alarm.soundEnabled!==false)events.push({id:`alarm:${alarm.id}:${dueAt}`,dueAt,source:'Alarma',title:alarm.label||'Alarma',href:'/preview-alarms/',sound:alarm.soundChoice||'digital'});
    if(alarm.days?.length)alarm.nextAt=nextAlarmOccurrence(alarm,Date.now()+1000);else alarm.enabled=false;
    changed=true;
  }
  if(changed)save(ALARMS_KEY,state,'odin:alarms-updated');
  return events;
}
function advanceFocus(state,{notify=true,completed=true}={}){
  const previous=state.session.phase,endedSession=state.session.sessionIndex,dueAt=state.session.endAt;
  if(previous==='focus'&&completed){state.history=Array.isArray(state.history)?state.history:[];state.history.push(Date.now());state.history=state.history.slice(-500);}
  if(previous==='focus')state.session.phase=endedSession>=state.settings.sessions?'long':'short';
  else{state.session.phase='focus';state.session.sessionIndex=previous==='long'?1:Math.min(state.settings.sessions,endedSession+1);}
  const minutes=state.session.phase==='focus'?state.settings.focusMinutes:state.session.phase==='short'?state.settings.shortMinutes:state.settings.longMinutes;
  state.session.duration=minutes*60000;state.session.remaining=state.session.duration;state.session.running=Boolean(state.settings.autoStart);state.session.endAt=state.session.running?Date.now()+state.session.duration:0;
  save(FOCUS_KEY,state,'odin:focus-updated');
  return notify&&state.settings.soundEnabled!==false?[{id:`focus:${previous}:${dueAt}`,dueAt,source:'Concentración',title:previous==='focus'?'Concentración terminada':'Descanso terminado',href:'/preview-focus/',sound:state.settings.soundChoice||'bell'}]:[];
}
function checkGlobalFocus(){const state=read(FOCUS_KEY),session=state?.session;return session?.running&&session.endAt&&session.endAt<=Date.now()?advanceFocus(state):[];}
function checkGlobalCountdowns(){
  const state=readCountdownState(localStorage),now=Date.now(),recent=new Date(now-300000);
  const personal=state.personal.filter(item=>item.enabled!==false).map(item=>({item,occurrence:nextOccurrence(item,recent)})).filter(({occurrence})=>occurrence&&occurrence.targetAt<=now).map(({item,occurrence})=>({id:item.id,name:item.name,targetAt:occurrence.targetAt,item}));
  const general=new Map([...dueGeneralEvents(recent),...dueGeneralEvents(new Date(now))].filter(item=>item.targetAt<=now&&isGeneralEventEnabled(state,item.id)).map(item=>[`general:${item.id}:${item.targetAt}`,{...item,id:`general:${item.id}`}]))
  const events=[];let changed=false;
  for(const event of [...personal,...general.values()]){
    const notified=event.item?event.item.notifiedOccurrence===String(event.targetAt):state.notifiedDefaults?.[event.id]===event.targetAt;
    if(notified)continue;
    if(event.item)event.item.notifiedOccurrence=String(event.targetAt);else{state.notifiedDefaults||={};state.notifiedDefaults[event.id]=event.targetAt;}
    changed=true;
    if(state.settings?.soundEnabled!==false)events.push({id:`countdown:${event.id}:${event.targetAt}`,dueAt:event.targetAt,source:'Cuenta atrás',title:event.name,href:'/preview-countdown/',sound:state.settings?.soundChoice||'bell'});
  }
  if(changed){writeCountdownState(state,localStorage);window.dispatchEvent(new Event('odin:countdowns-updated'));}
  return events;
}
function detectDueAlerts(){
  const events=[...checkGlobalAlarms(),...checkGlobalTimer(),...checkGlobalFocus(),...checkGlobalCountdowns()];
  events.sort((a,b)=>a.dueAt-b.dueAt);
  for(const event of events)submitMasterAlert(event);
}
window.addEventListener('odin:preview-sound',event=>previewMasterSound(event.detail?.choice||'bell'));
window.addEventListener('odin:focus-skip',()=>{void withMasterLock(()=>{const state=read(FOCUS_KEY);if(state)advanceFocus(state,{notify:false,completed:false});}).catch(console.error);});
window.addEventListener('odin:alert',event=>{const detail=event.detail||{};void withMasterLock(()=>submitMasterAlert({id:detail.id||`external:${Date.now()}`,dueAt:detail.dueAt||Date.now(),source:detail.source||'Aviso',title:detail.title||'Aviso',sound:detail.sound||'bell',href:detail.href||''})).catch(console.error);});
const tick=()=>{void runMasterCycle(detectDueAlerts).catch(console.error);};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',tick,{once:true});else setTimeout(tick,0);
setInterval(tick,250);
