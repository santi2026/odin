import {localStorage} from '../profile-store.js?v=2';
import {locale,say} from '../language.js';
const STORAGE_KEY = 'odin-timer-v1';
const defaults = { stopwatch:{ running:false, accumulated:0, startedAt:0, laps:[] }, timer:{ duration:1500000, remaining:1500000, running:false, endAt:0, completedAway:false }, settings:{ soundEnabled:true, soundChoice:'bell' } };
let state = loadState();
let lastTimerSecond = -1;

const $ = (selector) => document.querySelector(selector);
const stopwatchTab = $('#stopwatch-tab'), timerTab = $('#timer-tab');
const stopwatchPanel = $('#stopwatch-panel'), timerPanel = $('#timer-panel');
const stopwatchTime = $('#stopwatch-time'), stopwatchStatus = $('#stopwatch-status');
const stopwatchToggle = $('#stopwatch-toggle'), lapButton = $('#lap-button'), stopwatchReset = $('#stopwatch-reset');
const lapsList = $('#laps-list'), clearLaps = $('#clear-laps');
const timerTime = $('#timer-time'), timerStatus = $('#timer-status'), timerRing = $('#timer-ring');
const timerToggle = $('#timer-toggle'), timerReset = $('#timer-reset');
const hoursInput = $('#timer-hours'), minutesInput = $('#timer-minutes'), secondsInput = $('#timer-seconds');
const recoveryNote = $('#recovery-note'), recoveryText = $('#recovery-text');
const soundEnabled = $('#sound-enabled');
const soundChoice = $('#sound-choice'), previewSound = $('#preview-sound');

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return structuredClone(defaults);
    const next = { ...saved, stopwatch:{...defaults.stopwatch,...saved.stopwatch}, timer:{...defaults.timer,...saved.timer}, settings:{...defaults.settings,...saved.settings} };
    return next;
  } catch { return structuredClone(defaults); }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function syncExternalState() { state=loadState(); renderInputs(); renderLaps(); render(); }
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY)syncExternalState();});
window.addEventListener('odin:timer-updated',syncExternalState);
function stopwatchElapsed(now = Date.now()) { return state.stopwatch.accumulated + (state.stopwatch.running ? now - state.stopwatch.startedAt : 0); }
function timerRemaining(now = Date.now()) { return state.timer.running ? Math.max(0, state.timer.endAt - now) : state.timer.remaining; }
function two(value) { return String(value).padStart(2,'0'); }
function formatStopwatch(ms) { const total = Math.max(0,ms); const cs = Math.floor(total / 10) % 100; const seconds = Math.floor(total / 1000) % 60; const minutes = Math.floor(total / 60000) % 60; const hours = Math.floor(total / 3600000); return `${hours ? `${two(hours)}:` : ''}${two(minutes)}:${two(seconds)}<span>.${two(cs)}</span>`; }
function formatTimer(ms) { const total = Math.ceil(Math.max(0,ms) / 1000); const seconds = total % 60; const minutes = Math.floor(total / 60) % 60; const hours = Math.floor(total / 3600); return hours ? `${two(hours)}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`; }
const durationHours = new Intl.NumberFormat(locale,{style:'unit',unit:'hour',unitDisplay:'long'});
const durationMinutes = new Intl.NumberFormat(locale,{style:'unit',unit:'minute',unitDisplay:'long'});
function durationLabel(ms) {
  const seconds=Math.round(ms/1000);
  if(seconds%3600===0)return durationHours.format(seconds/3600);
  if(seconds%60===0)return durationMinutes.format(seconds/60);
  return `${Math.floor(seconds/60)} min ${seconds%60} s`;
}
function setMode(mode) { const stopwatch = mode === 'stopwatch'; stopwatchPanel.hidden = !stopwatch; timerPanel.hidden = stopwatch; stopwatchTab.classList.toggle('active',stopwatch); timerTab.classList.toggle('active',!stopwatch); stopwatchTab.setAttribute('aria-selected',String(stopwatch)); timerTab.setAttribute('aria-selected',String(!stopwatch)); }

function renderLaps() {
  if (!state.stopwatch.laps.length) { lapsList.innerHTML = '<li class="empty-laps">Las vueltas aparecerán aquí.</li>'; clearLaps.hidden = true; return; }
  clearLaps.hidden = false;
  const reversed = [...state.stopwatch.laps].reverse();
  lapsList.innerHTML = reversed.map((lap,index) => { const number = state.stopwatch.laps.length-index; const previous = number > 1 ? state.stopwatch.laps[number-2] : 0; return `<li><span>Vuelta ${two(number)}</span><b>${formatStopwatch(lap-previous)}</b><small>${formatStopwatch(lap)}</small></li>`; }).join('');
}
function renderInputs() { const total = Math.round(state.timer.duration/1000); hoursInput.value = Math.floor(total/3600); minutesInput.value = Math.floor(total/60)%60; secondsInput.value = total%60; }
function render(now = Date.now()) {
  const elapsed=stopwatchElapsed(now),remaining=timerRemaining(now);
  const pause=say('Pausar','Pausa','Pause'),resume=say('Continuar','Continua','Resume'),start=say('Iniciar','Inicia','Start');
  const running=say('En marcha','En marxa','Running'),paused=say('En pausa','En pausa','Paused');
  stopwatchTime.innerHTML=formatStopwatch(elapsed);
  stopwatchToggle.textContent=state.stopwatch.running?pause:elapsed?resume:start;
  stopwatchStatus.textContent=state.stopwatch.running?running:elapsed?paused:say('Preparado','Preparat','Ready');
  lapButton.disabled=!state.stopwatch.running;
  stopwatchReset.disabled=!elapsed;
  timerTime.textContent=formatTimer(remaining);
  timerToggle.textContent=state.timer.running?pause:remaining&&remaining<state.timer.duration?resume:start;
  timerToggle.disabled=remaining<=0;
  timerStatus.textContent=remaining<=0?say('Tiempo cumplido','Temps acabat','Time is up'):state.timer.running?running:durationLabel(remaining);
  const progress=state.timer.duration?remaining/state.timer.duration*100:0;
  timerRing.style.setProperty('--progress',`${progress}%`);
  timerRing.classList.toggle('is-running',state.timer.running);
  timerRing.classList.toggle('is-finished',remaining<=0);
  const currentSecond=Math.ceil(remaining/1000);
  if(currentSecond!==lastTimerSecond){
    lastTimerSecond=currentSecond;
    document.title=state.timer.running?`${formatTimer(remaining)} · ODÍN`:
      say('Temporizador y cronómetro · ODÍN','Temporitzador i cronòmetre · ODÍN','Timer and stopwatch · ODÍN');
  }
}
stopwatchTab.addEventListener('click',()=>setMode('stopwatch')); timerTab.addEventListener('click',()=>setMode('timer'));
stopwatchToggle.addEventListener('click',()=>{ if(state.stopwatch.running){ state.stopwatch.accumulated=stopwatchElapsed(); state.stopwatch.running=false; } else { state.stopwatch.startedAt=Date.now(); state.stopwatch.running=true; } saveState(); render(); });
lapButton.addEventListener('click',()=>{ state.stopwatch.laps.push(stopwatchElapsed()); saveState(); renderLaps(); });
stopwatchReset.addEventListener('click',()=>{ state.stopwatch={...defaults.stopwatch,laps:[]}; saveState(); renderLaps(); render(); });
clearLaps.addEventListener('click',()=>{ state.stopwatch.laps=[]; saveState(); renderLaps(); });
timerToggle.addEventListener('click',()=>{ if(state.timer.running){ state.timer.remaining=timerRemaining(); state.timer.running=false; } else if(state.timer.remaining>0){ state.timer.endAt=Date.now()+state.timer.remaining; state.timer.running=true; state.timer.completedAway=false; } saveState(); render(); });
timerReset.addEventListener('click',()=>{ state.timer.running=false; state.timer.duration=state.preferredDuration??state.timer.duration; state.timer.remaining=state.timer.duration; state.timer.endAt=0; state.timer.completedAway=false; saveState(); renderInputs(); render(); });
function applyInputs(){ if(state.timer.running)return; const seconds=Math.min(359999,Math.max(1,(+hoursInput.value||0)*3600+(+minutesInput.value||0)*60+(+secondsInput.value||0))); setDuration(seconds*1000); }
function setDuration(duration){ state.preferredDuration=duration; state.timer.duration=duration; state.timer.remaining=duration; state.timer.completedAway=false; saveState(); renderInputs(); render(); }
[hoursInput,minutesInput,secondsInput].forEach(input=>input.addEventListener('change',applyInputs));
document.querySelectorAll('[data-minutes]').forEach(button=>button.addEventListener('click',()=>{ if(!state.timer.running)setDuration(+button.dataset.minutes*60000); }));
$('#dismiss-recovery').addEventListener('click',()=>{ recoveryNote.hidden=true; state.timer.completedAway=false; saveState(); });
soundEnabled.checked = state.settings.soundEnabled;
soundEnabled.addEventListener('change',()=>{ state.settings.soundEnabled=soundEnabled.checked; saveState(); });
soundChoice.value = state.settings.soundChoice;
soundChoice.addEventListener('change',()=>{ state.settings.soundChoice=soundChoice.value; saveState(); });
previewSound.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('odin:preview-sound',{detail:{choice:soundChoice.value}})));

if (state.timer.completedAway) { recoveryText.textContent='El temporizador terminó mientras no estabas.'; recoveryNote.hidden=false; }
else if (state.stopwatch.running || state.timer.running) { recoveryText.textContent='Hemos recuperado la sesión que estaba en marcha.'; recoveryNote.hidden=false; }
renderInputs(); renderLaps(); render(); setInterval(()=>render(),33);
