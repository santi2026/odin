import {localStorage} from '../profile-store.js?v=2';
import {say} from '../language.js';
const KEY='odin-focus-v1';
const defaults={settings:{focusMinutes:25,shortMinutes:5,longMinutes:15,sessions:4,autoStart:false,soundEnabled:true,soundChoice:'bell'},session:{phase:'focus',sessionIndex:1,running:false,duration:1500000,remaining:1500000,endAt:0},history:[]};
const $=selector=>document.querySelector(selector); let state=load(), snapshot='';
const time=$('#focus-time'), phaseLabel=$('#phase-label'), sessionLabel=$('#session-label'), status=$('#focus-status'), ring=$('#pomodoro-ring'), toggle=$('#focus-toggle'), skip=$('#focus-skip'), reset=$('#focus-reset');
const inputs={focusMinutes:$('#focus-minutes'),shortMinutes:$('#short-minutes'),longMinutes:$('#long-minutes'),sessions:$('#sessions-count'),autoStart:$('#auto-start'),soundEnabled:$('#focus-sound-enabled'),soundChoice:$('#focus-sound')};
function clone(value){return JSON.parse(JSON.stringify(value));} function load(){try{const saved=JSON.parse(localStorage.getItem(KEY));return {settings:{...defaults.settings,...saved?.settings},session:{...defaults.session,...saved?.session},history:Array.isArray(saved?.history)?saved.history:[]};}catch{return clone(defaults);}}
function save(){localStorage.setItem(KEY,JSON.stringify(state));snapshot=localStorage.getItem(KEY);}
function durationFor(phase){return (phase==='focus'?state.settings.focusMinutes:phase==='short'?state.settings.shortMinutes:state.settings.longMinutes)*60000;}
function remaining(now=Date.now()){return state.session.running?Math.max(0,state.session.endAt-now):state.session.remaining;}
function two(value){return String(value).padStart(2,'0');} function format(ms){const seconds=Math.ceil(ms/1000);return `${two(Math.floor(seconds/60))}:${two(seconds%60)}`;}
function phaseName(phase){
  if(phase==='focus')return say('Concentración','Concentració','Focus');
  if(phase==='short')return say('Descanso corto','Descans curt','Short break');
  return say('Descanso largo','Descans llarg','Long break');
}
function render(){
  const left=remaining(),progress=state.session.duration?left/state.session.duration*100:0;
  const {phase,sessionIndex,running,duration}=state.session,total=state.settings.sessions;
  time.textContent=format(left);
  phaseLabel.textContent=phaseName(phase);
  sessionLabel.textContent=phase==='focus'
    ?say(`Sesión ${sessionIndex} de ${total}`,`Sessió ${sessionIndex} de ${total}`,`Session ${sessionIndex} of ${total}`)
    :say(`Después de la sesión ${sessionIndex}`,`Després de la sessió ${sessionIndex}`,`After session ${sessionIndex}`);
  status.textContent=running?say('En marcha','En marxa','Running'):left<duration?say('En pausa','En pausa','Paused'):say('Preparado para empezar','A punt per començar','Ready to start');
  toggle.textContent=running?say('Pausar','Pausa','Pause'):left<duration?say('Continuar','Continua','Resume'):say('Iniciar','Inicia','Start');
  ring.style.setProperty('--focus-progress',`${progress}%`);
  ring.dataset.phase=phase;
  $('#focus-pill').classList.toggle('active',phase==='focus');
  $('#break-pill').classList.toggle('active',phase!=='focus');
  const today=new Date().toDateString();
  $('#today-count').textContent=state.history.filter(item=>new Date(item).toDateString()===today).length;
  document.title=running?`${format(left)} · ${phaseName(phase)} · ODÍN`:say('Concentración · Pomodoro · ODÍN','Concentració · Pomodoro · ODÍN','Focus · Pomodoro · ODÍN');
}
function syncInputs(){for(const key of ['focusMinutes','shortMinutes','longMinutes','sessions'])inputs[key].value=state.settings[key];inputs.autoStart.checked=state.settings.autoStart;inputs.soundEnabled.checked=state.settings.soundEnabled;inputs.soundChoice.value=state.settings.soundChoice;}
function prepareCurrent(){state.session.duration=durationFor(state.session.phase);state.session.remaining=state.session.duration;state.session.running=false;state.session.endAt=0;}
toggle.addEventListener('click',()=>{if(state.session.running){state.session.remaining=remaining();state.session.running=false;}else{state.session.endAt=Date.now()+state.session.remaining;state.session.running=true;}save();render();});
skip.addEventListener('click',()=>{window.dispatchEvent(new CustomEvent('odin:focus-skip'));setTimeout(()=>{state=load();render();},20);});
reset.addEventListener('click',()=>{state.session={...defaults.session,sessionIndex:1,duration:state.settings.focusMinutes*60000,remaining:state.settings.focusMinutes*60000};save();render();});
for(const key of ['focusMinutes','shortMinutes','longMinutes','sessions'])inputs[key].addEventListener('change',()=>{state.settings[key]=Math.max(+inputs[key].min,Math.min(+inputs[key].max,+inputs[key].value||defaults.settings[key]));if(!state.session.running&&state.session.remaining===state.session.duration)prepareCurrent();save();syncInputs();render();});
for(const key of ['autoStart','soundEnabled'])inputs[key].addEventListener('change',()=>{state.settings[key]=inputs[key].checked;save();});inputs.soundChoice.addEventListener('change',()=>{state.settings.soundChoice=inputs.soundChoice.value;save();});$('#test-focus-sound').addEventListener('click',()=>window.dispatchEvent(new CustomEvent('odin:preview-sound',{detail:{choice:inputs.soundChoice.value}})));
window.addEventListener('odin:focus-updated',()=>{state=load();render();});setInterval(()=>{const current=localStorage.getItem(KEY)||'';if(current!==snapshot){state=load();snapshot=current;}render();},250);
syncInputs();render();
