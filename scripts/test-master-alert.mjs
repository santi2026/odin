import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {MASTER_KEY,ALERT_LIFETIME,ALERT_SOUNDS,activeMaster,receiveMaster,masterTiming,snoozeMaster,soundChoice} from '../master-alert-core.js';
import {nextOccurrence,readCountdownState,writeCountdownState} from '../countdown-data.js';
import {buildBackup} from '../preview-admin/admin-core.js';

const minute=60_000,now=Date.now(),event={id:'alarm:a:1',source:'Alarma',title:'Reunión',dueAt:now,sound:'digital',href:'/preview-alarms/'};
let master=receiveMaster(null,event,now);
assert.equal(master.sound,'digital');assert.equal(masterTiming(master,now).slot,0);
assert.equal(masterTiming(master,now+2*minute+500).slot,2,'Recovery skips elapsed slots instead of replaying them');
assert.equal(masterTiming(master,now+4*minute).slot,4);
assert.equal(activeMaster(master,now+ALERT_LIFETIME),null,'Five-minute boundary expires');
assert.equal(receiveMaster(null,event,now+ALERT_LIFETIME),null,'Old events cannot revive');
assert.equal(receiveMaster(master,{...event,id:'timer:2',sound:'bell'},now+minute).id,event.id,'Concurrent events are absorbed without replacing sound/title');
assert.equal(receiveMaster(master,{...event,id:'timer:2',sound:'bell'},now+minute).sound,'digital');
let postponed=snoozeMaster(master,30,'gentle',now+minute);
assert.equal(postponed.dueAt,now+31*minute);assert.equal(postponed.originalDueAt,now);assert.equal(postponed.title,'Reunión');assert.equal(postponed.sound,'gentle');
assert.equal(master.sound,'digital','Snooze does not mutate source/master');
assert.equal(masterTiming(postponed,now+10*minute).waiting,true);
assert.equal(receiveMaster(postponed,{...event,id:'other',dueAt:now+2*minute},now+2*minute).id,event.id,'Pending snooze also absorbs concurrent events');
assert.equal(activeMaster(postponed,now+36*minute),null);
assert.equal(snoozeMaster(master,4,'bell',now).dueAt,now);assert.equal(snoozeMaster(master,31,'bell',now).dueAt,now);
assert.equal(masterTiming(JSON.parse(JSON.stringify(postponed)),now+postponed.dueAt-now+1).slot,0,'Recovery preserves snoozed deadline');

const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
const events=[],submitted=[],listeners={};
const sources=(await readFile(new URL('../alert-sources.js',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'');
const sourceContext=vm.createContext({localStorage:storage,window:{dispatchEvent:event=>events.push(event.type),addEventListener:(name,fn)=>listeners[name]=fn},document:{readyState:'loading',addEventListener(){}},Date,Event,Map,console,setTimeout(){},setInterval(){},nextOccurrence,readCountdownState:()=>readCountdownState(storage),writeCountdownState:state=>writeCountdownState(state,storage),dueGeneralEvents:()=>[],isGeneralEventEnabled:()=>true,runMasterCycle:fn=>{fn?.();return Promise.resolve();},withMasterLock:fn=>Promise.resolve(fn()),previewMasterSound(){},submitMasterAlert:candidate=>{submitted.push(candidate);const state=receiveMaster(JSON.parse(storage.getItem(MASTER_KEY)||'null'),candidate);if(state)storage.setItem(MASTER_KEY,JSON.stringify(state));}});
vm.runInContext(sources+'\nglobalThis.detect=detectDueAlerts;',sourceContext);
storage.setItem('odin-alarms-v1',JSON.stringify({alarms:[{id:'one',time:'10:00',label:'Reunión',enabled:true,nextAt:now-1000,days:[],soundChoice:'digital'},{id:'daily',time:'11:00',label:'Diaria',enabled:true,nextAt:now-900,days:[0,1,2,3,4,5,6],soundChoice:'bell'}]}));
storage.setItem('odin-timer-v1',JSON.stringify({timer:{running:true,endAt:now-800,duration:1000,remaining:1000},settings:{soundEnabled:true,soundChoice:'triple'}}));
storage.setItem('odin-focus-v1',JSON.stringify({settings:{focusMinutes:25,shortMinutes:5,longMinutes:15,sessions:4,autoStart:false,soundEnabled:true},session:{phase:'focus',sessionIndex:1,running:true,endAt:now-700},history:[]}));
const date=new Date(now-2*minute);
storage.setItem('odin-countdowns-v1',JSON.stringify({personal:[{id:'countdown',name:'Entrega',category:'reminder',year:date.getFullYear(),month:date.getMonth()+1,day:date.getDate(),time:`${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`,annual:false,enabled:true}],settings:{soundEnabled:true,soundChoice:'gentle'}}));
sourceContext.detect();
master=JSON.parse(storage.getItem(MASTER_KEY));assert.ok(master);assert.equal(master.source,'Cuenta atrás','The earliest due occurrence owns the master');
const alarms=JSON.parse(storage.getItem('odin-alarms-v1')).alarms;assert.equal(alarms[0].enabled,false);assert.equal(alarms[1].enabled,true);assert.ok(alarms[1].nextAt>now,'Recurring alarms retain their future schedule');
assert.equal(JSON.parse(storage.getItem('odin-timer-v1')).timer.running,false,'Timer completion uses the central engine even on timer page');
assert.equal(JSON.parse(storage.getItem('odin-focus-v1')).session.phase,'short');
const count=submitted.length;sourceContext.detect();assert.equal(submitted.length,count,'Consumed/absorbed sources do not queue again');
const backup=buildBackup(storage);assert.ok(!JSON.stringify(backup).includes(MASTER_KEY));assert.ok(!Object.keys(backup.secciones).includes('aviso_maestro'),'Transient reminders are excluded from configuration backups');
storage.removeItem(MASTER_KEY);sourceContext.detect();assert.equal(storage.getItem(MASTER_KEY),null,'Stopping does not release an absorbed queue');

// Run two real runtime instances with shared storage and serialized browser locks.
values.clear();let clock=now,plays=0;
class TestDate extends Date{static now(){return clock;}}
const locks={request:async(_name,_options,fn)=>fn({name:'odin-master-alert'})};
class TestAudio{state='running';currentTime=0;resume(){return Promise.resolve();}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){return this;},disconnect(){}};}createOscillator(){return {frequency:{setValueAtTime(){}},connect:node=>node,start(){plays++;},stop(){},disconnect(){}};}}
const runtime=(await readFile(new URL('../master-alert.js',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'').replace(/export /g,'');
function makeRuntime(id){const context=vm.createContext({localStorage:storage,crypto:{randomUUID:()=>id},navigator:{locks},document:{addEventListener(){}},window:{addEventListener(){},dispatchEvent(){}},Event,Date:TestDate,Set,Intl,AudioContext:TestAudio,console,setTimeout(){},MASTER_KEY,ALERT_SOUNDS,soundChoice,activeMaster:(value,time=clock)=>activeMaster(value,time),receiveMaster:(value,candidate,time=clock)=>receiveMaster(value,candidate,time),masterTiming:(value,time=clock)=>masterTiming(value,time),snoozeMaster});vm.runInContext(runtime+'\nglobalThis.cycle=runMasterCycle;globalThis.submit=submitMasterAlert;globalThis.stop=stopMasterAlert;globalThis.hide=hideView;',context);return context;}
const first=makeRuntime('first'),second=makeRuntime('second');
await first.cycle(()=>first.submit(event));const firstSounds=plays;assert.ok(firstSounds>0);
await second.cycle();assert.equal(plays,firstSounds,'A second tab cannot replay the same sound slot');
clock+=minute;await first.cycle();assert.ok(plays>firstSounds);const repeatSounds=plays;
await second.cycle();assert.equal(plays,repeatSounds);
clock=now+4*minute+1000;await second.cycle();const resumedSounds=plays;assert.ok(resumedSounds>repeatSounds,'Another tab recovers the pending master after owner lease expires');
await first.cycle();assert.equal(plays,resumedSounds,'Recovery plays only once');
clock=now+ALERT_LIFETIME;await second.cycle();assert.equal(storage.getItem(MASTER_KEY),null,'Expired temporary state is deleted');
const timerSource=await readFile(new URL('../preview-timer/timer.js',import.meta.url),'utf8');assert.ok(!timerSource.includes('AudioContext'),'Tools no longer own an independent audio engine');
clock=now;
storage.setItem(MASTER_KEY,JSON.stringify(snoozeMaster(receiveMaster(null,event,clock),5,'bell',clock)));
let closed=0;
first.hide({panel:{hidden:false},content:{hidden:true},wasHidden:false,kind:'floating',doc:{body:{classList:{remove(){}}}},ephemeral:true,host:{close(){closed++;}}});
assert.equal(closed,0,'Snoozing must keep the alert-created floating window open to display the countdown');
assert.equal(await second.stop('stale-id'),false,'A stale control cannot cancel a different alert');
assert.ok(storage.getItem(MASTER_KEY));
assert.equal(await second.stop(event.id),true,'A postponed reminder can be stopped from another tab');
assert.equal(storage.getItem(MASTER_KEY),null);
const afterStop=plays;clock+=6*minute;await first.cycle();assert.equal(plays,afterStop,'Stopped snooze never rings later');
console.log('MASTER_ALERT_TESTS=PASS');
