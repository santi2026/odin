import {localStorage} from './profile-store.js?v=2';
import {MASTER_KEY,ALERT_SOUNDS,alertSoundLabel,activeMaster,receiveMaster,masterTiming,snoozeMaster,soundChoice,masterTitle} from './master-alert-core.js?v=2';
import {language,locale,say} from './language.js';

const owner=crypto.randomUUID(),FLOAT_KEY='odin-alert-float-presence-v1',LOCK_KEY='odin-alert-lock-v1';
const views=new Set();
let floating=null,pageView=null,audio=null,cycleBusy=false,resuming=false;
const tones=new Set();
const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
const duration=ms=>{const total=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;};

export function withMasterLock(callback,{ifAvailable=false}={}){
  if(navigator.locks)return navigator.locks.request(window.odinProfile?.channel('odin-master-alert')??'odin-master-alert',{ifAvailable},lock=>lock?callback():undefined);
  // Fallback for older browsers: short-lived ownership, released synchronously.
  const lock=read(LOCK_KEY),now=Date.now();
  if(lock?.until>now&&lock.owner!==owner){return ifAvailable?Promise.resolve():new Promise(resolve=>setTimeout(()=>resolve(withMasterLock(callback)),60));}
  localStorage.setItem(LOCK_KEY,JSON.stringify({owner,until:now+1500}));
  if(read(LOCK_KEY)?.owner!==owner)return Promise.resolve();
  try{return Promise.resolve(callback());}finally{if(read(LOCK_KEY)?.owner===owner)localStorage.removeItem(LOCK_KEY);}
}
function saveMaster(value){
  const previous=localStorage.getItem(MASTER_KEY),next=value?JSON.stringify(value):null;
  if(previous===next)return;
  if(next)localStorage.setItem(MASTER_KEY,next);else localStorage.removeItem(MASTER_KEY);
  window.dispatchEvent(new Event('odin:master-alert-updated'));
}
export function stopMasterAlert(id){return withMasterLock(()=>{const master=activeMaster(read(MASTER_KEY));if(master?.id!==id)return false;stopMasterSound();saveMaster(null);renderMasterViews();return true;});}
// Called only inside the same lock as source completion/scheduling changes.
export function submitMasterAlert(event){saveMaster(receiveMaster(read(MASTER_KEY),event));}

function unlockAudio(){
  try{audio ||= new AudioContext();if(audio.state==='suspended'&&!resuming){resuming=true;audio.resume().then(()=>runMasterCycle()).catch(()=>{}).finally(()=>{resuming=false;});}}catch{}
}
export function stopMasterSound(){for(const tone of tones){try{tone.stop();}catch{}}tones.clear();}
function tone(ctx,frequency,start,length,volume=.2,type='sine'){
  const gain=ctx.createGain(),osc=ctx.createOscillator();osc.type=type;osc.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.025);gain.gain.exponentialRampToValueAtTime(.001,start+length);osc.connect(gain).connect(ctx.destination);tones.add(osc);osc.onended=()=>{tones.delete(osc);osc.disconnect();gain.disconnect();};osc.start(start);osc.stop(start+length+.02);
}
function playMasterSound(choice){
  unlockAudio();if(audio?.state!=='running')return false;
  stopMasterSound();const now=audio.currentTime+.03;
  if(choice==='digital')[0,.22,.44,.82,1.04,1.26].forEach((delay,i)=>tone(audio,i<3?880:1040,now+delay,.16,.18,'square'));
  else if(choice==='triple')[0,.5,1].forEach(delay=>{tone(audio,660,now+delay,.32,.24);tone(audio,990,now+delay+.07,.28,.18);});
  else if(choice==='gentle'){tone(audio,523.25,now,.8,.14);tone(audio,659.25,now+.15,.9,.12);tone(audio,783.99,now+.3,1,.1);}
  else{tone(audio,784,now,.9,.26);tone(audio,1175,now+.08,1.15,.2);tone(audio,1568,now+.16,1.3,.14);}
  return true;
}
export function previewMasterSound(choice){
  // Previews share the same audio channel; background tabs cannot interrupt a master.
  const master=activeMaster(read(MASTER_KEY));if(master&&master.displayOwner!==owner)return;
  playMasterSound(soundChoice(choice));
}

function addStyles(doc){const existing=doc.querySelector('[data-master-alert-style]');if(existing)return existing;const link=doc.createElement('link');link.rel='stylesheet';link.href='/master-alert.css?v=3';link.dataset.masterAlertStyle='';link.addEventListener('load',renderMasterViews,{once:true});doc.head.append(link);return link;}
function makeView(doc,root,kind){
  const styles=addStyles(doc),panel=doc.createElement('section');panel.className=`am-view am-${kind}`;panel.hidden=true;panel.setAttribute('role','alertdialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','Aviso maestro de ODÍN');panel.tabIndex=-1;
  panel.innerHTML=`<div class="am-panel"><header class="am-header"><span><b>✦ ODÍN</b> / Centro de tiempo</span><button class="am-open" type="button" title="Abrir centro flotante" aria-label="Abrir centro flotante">↗</button></header><div class="am-body"><div class="am-source"><span data-source></span><time></time></div><h2></h2><div class="am-count"><span data-next-label>Volverá a sonar en</span><strong data-next></strong></div><div class="am-progress" aria-hidden="true"><i></i></div><div class="am-timing"><span data-attempt></span><span>Se detendrá en <b data-expiry></b></span></div><label class="am-sound-label">Sonido al volver a avisar</label><div class="am-control-row"><select class="am-sound" aria-label="Sonido del recordatorio">${Object.keys(ALERT_SOUNDS).map(id=>`<option value="${id}">${alertSoundLabel(id,language)}</option>`).join('')}</select><button class="am-preview" type="button">♪ Probar</button></div><small class="am-sound-note"></small><div class="am-control-row am-reminder"><button class="am-snooze" type="button">◷ Recordar en</button><select class="am-minutes" aria-label="Minutos de aplazamiento">${[5,10,15,20,25,30].map(value=>`<option value="${value}">${value} ${say('minutos','minuts','minutes')}</option>`).join('')}</select></div><button class="am-stop" type="button">■ Parar</button><p class="am-audio-note" hidden>El navegador necesita una pulsación para activar el sonido. <button class="am-enable" type="button">Activar sonido</button></p></div></div>`;
  root.insertBefore(panel,root.firstChild);
  const view={doc,panel,kind,styles,alertId:'',previousFocus:null,content:null,wasHidden:false,ephemeral:false,host:doc.defaultView,originalSize:null};views.add(view);
  const sound=panel.querySelector('.am-sound'),minutes=panel.querySelector('.am-minutes');
  const updateNote=()=>{const master=activeMaster(read(MASTER_KEY));panel.querySelector('.am-sound-note').textContent=sound.value===master?.sound?'Sonido heredado del aviso':'Cambio solo para este recordatorio';};
  sound.addEventListener('change',updateNote);
  panel.querySelector('.am-preview').addEventListener('click',()=>previewMasterSound(sound.value));
  panel.querySelector('.am-enable').addEventListener('click',unlockAudio);
  for(const action of ['stop','snooze'])panel.querySelector(`.am-${action}`).addEventListener('click',()=>{
    stopMasterSound();const id=view.alertId;
    void withMasterLock(()=>{const master=activeMaster(read(MASTER_KEY));if(master?.id!==id)return;saveMaster(action==='stop'?null:snoozeMaster(master,minutes.value,sound.value));renderMasterViews();}).catch(console.error);
  });
  panel.querySelector('.am-open').addEventListener('click',()=>{
    if(kind==='floating'){try{view.originalSize||={width:view.host.outerWidth,height:view.host.outerHeight};view.host.resizeTo(Math.max(view.host.outerWidth,470),Math.max(view.host.outerHeight,680));}catch{}}
    else window.odinOpenTimeFloat?.({forAlert:true}).catch(error=>{panel.querySelector('.am-audio-note').hidden=false;panel.querySelector('.am-audio-note').textContent=error.message;});
  });
  doc.addEventListener('pointerdown',unlockAudio,{capture:true});doc.addEventListener('keydown',unlockAudio,{capture:true});
  panel.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const buttons=[...panel.querySelectorAll('button:not([hidden]),select')].filter(el=>!el.disabled&&el.getClientRects().length);if(!buttons.length)return;const first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&(doc.activeElement===first||doc.activeElement===panel)){event.preventDefault();last.focus();}else if(!event.shiftKey&&(doc.activeElement===last||doc.activeElement===panel)){event.preventDefault();first.focus();}});
  return view;
}
function hideView(view){
  if(view.panel.hidden){if(view.ephemeral&&!activeMaster(read(MASTER_KEY)))view.host.close();return;}
  view.panel.hidden=true;
  if(view.content)view.content.hidden=view.wasHidden;
  if(view.kind==='floating')view.doc.body.classList.remove('am-showing');
  else view.doc.documentElement.classList.remove('am-overlay-open');
  if(view.previousFocus?.isConnected)view.previousFocus.focus();
  if(view.originalSize){try{view.host.resizeTo(view.originalSize.width,view.originalSize.height);}catch{}view.originalSize=null;}
  view.alertId='';
  // The user-created centre remains. Only a window opened for this alert closes.
  if(view.ephemeral&&!activeMaster(read(MASTER_KEY)))view.host.close();
}
export function registerMasterFloat(doc,root,host,{ephemeral=false}={}){
  if(floating)views.delete(floating);
  floating=makeView(doc,root,'floating');floating.host=host;floating.ephemeral=ephemeral;
  const current=floating;
  const cleanup=()=>{views.delete(current);if(floating===current){floating=null;if(read(FLOAT_KEY)?.owner===owner)localStorage.removeItem(FLOAT_KEY);stopMasterSound();}};
  host.addEventListener('pagehide',cleanup,{once:true});
  heartbeatFloat();void runMasterCycle();
}
function heartbeatFloat(){
  if(floating?.panel.isConnected)localStorage.setItem(FLOAT_KEY,JSON.stringify({owner,until:Date.now()+6000}));
  else if(floating){views.delete(floating);floating=null;}
}
export function renderMasterViews(){
  const master=activeMaster(read(MASTER_KEY)),timing=masterTiming(master),owned=master?.displayOwner===owner&&!timing?.waiting;
  if(!owned)stopMasterSound();
  if(owned&&!floating&&!pageView&&document.body)pageView=makeView(document,document.fullscreenElement||document.body,'overlay');
  for(const view of views){
    if(!owned||(floating?view!==floating:view!==pageView)){hideView(view);continue;}
    if(!view.styles.sheet)continue;
    const panel=view.panel;
    if(panel.hidden){view.previousFocus=view.doc.activeElement;if(view.content){view.wasHidden=view.content.hidden;view.content.hidden=true;}panel.hidden=false;if(view.kind==='floating')view.doc.body.classList.add('am-showing');else view.doc.documentElement.classList.add('am-overlay-open');panel.focus();if(view.kind==='floating'){panel.scrollTop=0;if(view.doc.scrollingElement)view.doc.scrollingElement.scrollTop=0;}}
    if(view.alertId!==master.id){view.alertId=master.id;panel.querySelector('.am-sound').value=master.sound;panel.querySelector('.am-minutes').value='5';panel.querySelector('.am-sound-note').textContent='Sonido heredado del aviso';}
    panel.querySelector('[data-source]').textContent='Aviso en curso';
    const title=masterTitle(master,language);
    panel.setAttribute('aria-label',title);
    panel.querySelector('h2').textContent=title;
    panel.querySelector('time').textContent=new Intl.DateTimeFormat(locale,{hour:'2-digit',minute:'2-digit'}).format(master.dueAt);
    panel.querySelector('[data-next-label]').textContent=timing.slot===4
      ?say('Último aviso · se detendrá en','Últim avís · s’aturarà d’aquí a','Last alert · stops in')
      :say('Volverá a sonar en','Tornarà a sonar d’aquí a','Rings again in');
    panel.querySelector('[data-next]').textContent=duration(timing.slot===4?timing.expiresIn:timing.nextSound);
    panel.querySelector('[data-expiry]').textContent=duration(timing.expiresIn);
    const attempt=timing.slot+1;
    panel.querySelector('[data-attempt]').textContent=say(`Aviso ${attempt} de 5`,`Avís ${attempt} de 5`,`Alert ${attempt} of 5`);
    panel.querySelector('.am-progress i').style.width=`${Math.max(0,Math.min(100,timing.expiresIn/3000))}%`;
    panel.querySelector('.am-audio-note').hidden=audio?.state==='running';
    const open=panel.querySelector('.am-open');open.hidden=view.kind==='overlay'&&!window.odinOpenTimeFloat;open.title=view.kind==='floating'?'Ampliar ventana':'Abrir centro flotante';open.setAttribute('aria-label',open.title);open.textContent=view.kind==='floating'?'↗ Ampliar':'↗ Abrir flotante';
  }
}
export async function runMasterCycle(detect=()=>{}){
  if(cycleBusy)return;cycleBusy=true;
  try{
    heartbeatFloat();
    await withMasterLock(()=>{
      const now=Date.now();saveMaster(activeMaster(read(MASTER_KEY),now));
      detect();
      let master=activeMaster(read(MASTER_KEY),now);
      if(master){
        const presence=read(FLOAT_KEY),preferred=presence?.until>now?presence.owner:null;
        if(preferred){master.displayOwner=preferred;master.displayUntil=now+6000;}
        else if(master.displayOwner===owner||!master.displayOwner||master.displayUntil<=now){master.displayOwner=owner;master.displayUntil=now+6000;}
        const timing=masterTiming(master,now);
        if(master.displayOwner===owner&&!timing.waiting){master.status='active';if(timing.slot>master.lastSoundSlot&&playMasterSound(master.sound))master.lastSoundSlot=timing.slot;}
        saveMaster(master);
      }
    },{ifAvailable:true});
    renderMasterViews();
  }finally{cycleBusy=false;}
}
window.addEventListener('storage',event=>{if([MASTER_KEY,FLOAT_KEY].includes(event.key))renderMasterViews();});
window.addEventListener('odin:profile-changing',stopMasterSound);
document.addEventListener('fullscreenchange',()=>{if(pageView)(document.fullscreenElement||document.body).append(pageView.panel);});
window.addEventListener('pagehide',()=>{stopMasterSound();if(read(FLOAT_KEY)?.owner===owner)localStorage.removeItem(FLOAT_KEY);});
document.addEventListener('pointerdown',unlockAudio,{capture:true,once:true});document.addEventListener('keydown',unlockAudio,{capture:true,once:true});
