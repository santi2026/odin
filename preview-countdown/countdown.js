import {COUNTDOWN_MAX,ageForOccurrence,anniversaryYears,categoryInfo,nextOccurrence,normalizeCountdownItem,readCountdownState,writeCountdownState} from '/countdown-data.js?v=2&profiles=2';
import {countdownEventName,isGeneralEventEnabled,nextGeneralEvents} from '/countdown-general.js?v=2&profiles=2';
import {calendarLabel} from '/calendar-data.js?v=3';
import {language,locale,say} from '../language.js';
import {westernSign} from '../preview-zodiac/zodiac-core.js';

const $=selector=>document.querySelector(selector);
let state=readCountdownState(),editingId=null,activeFilter='all';
const pad=value=>String(value).padStart(2,'0'),dateKey=date=>`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const html=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const searchable=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
function generalCatalog(){return nextGeneralEvents(new Date())}
function generalItems(){return generalCatalog().filter(item=>isGeneralEventEnabled(state,item.id))}
function personalItems(){return state.personal.filter(item=>item.enabled!==false).map(item=>{const occurrence=nextOccurrence(item);return occurrence?{...item,...occurrence}:null}).filter(Boolean)}
function allItems(){const seen=new Set();return[...personalItems(),...generalItems()].filter(item=>{const key=`${dateKey(new Date(item.targetAt))}:${searchable(item.name)}`;if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>a.targetAt-b.targetAt||a.name.localeCompare(b.name,'es'))}
function parts(targetAt){const diff=Math.max(0,targetAt-Date.now()),total=Math.floor(diff/1000);return{days:Math.floor(total/86400),hours:Math.floor(total/3600)%24,minutes:Math.floor(total/60)%60,due:dateKey(new Date(targetAt))===dateKey(new Date())||targetAt<=Date.now()}}
function dateLabel(targetAt){return new Intl.DateTimeFormat(locale,{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(targetAt)}
function save(){state=writeCountdownState(state);window.dispatchEvent(new Event('odin:countdowns-updated'))}
function categoryMeta(item){
  if(item.general)return{label:say('Generales','Generals','General'),color:'#d6b35d'};
  const {label,color}=categoryInfo(item.category);
  return{label:calendarLabel(label,language),color};
}
function itemDetail(item){
  if(item.general)return calendarLabel(item.detail||'Calendario',language);
  if(item.category==='birthday'){
    const age=ageForOccurrence(item,item.occurrenceYear);
    const sign=westernSign(item.month,item.day);
    const ageText=age!==null?say(`Cumple ${age} ${age===1?'año':'años'}`,`Fa ${age} ${age===1?'any':'anys'}`,`Turns ${age}`):say('Edad no indicada','Edat no indicada','Age not specified');
    return `${ageText} · ${sign.symbol} ${sign.name}`;
  }
  if(item.category==='anniversary'){
    const years=anniversaryYears(item,item.occurrenceYear);
    if(years!==null)return say(`${years} ${years===1?'año':'años'} de aniversario`,`${years} ${years===1?'any':'anys'} d’aniversari`,`${years}-year anniversary`);
  }
  return item.annual?say('Se repite cada año','Es repeteix cada any','Repeats every year'):'';
}

function render(){
  const items=allItems(),query=searchable($('#event-search').value.trim()),filtered=items.filter(item=>(activeFilter==='all'||item.category===activeFilter)&&(!query||[item.name,countdownEventName(item,language)].some(name=>searchable(name).includes(query)))),list=$('#countdown-list');
  const count=state.personal.length;
  $('#personal-count').textContent=say(`${count} de ${COUNTDOWN_MAX}`,`${count} de ${COUNTDOWN_MAX}`,`${count} of ${COUNTDOWN_MAX}`);
  const unit=filtered.length===1?say('acontecimiento','esdeveniment','event'):say('acontecimientos','esdeveniments','events');
  $('#event-total').textContent=`${filtered.length} ${unit}`;
  const nearest=items[0];$('#nearest-summary').textContent=nearest?`${countdownEventName(nearest,language)} · ${Math.max(0,Math.ceil((nearest.targetAt-Date.now())/86400000))} d`:'Sin acontecimientos';
  $('#countdown-limit').hidden=state.personal.length<COUNTDOWN_MAX||Boolean(editingId);$('#save-countdown').disabled=state.personal.length>=COUNTDOWN_MAX&&!editingId;
  list.innerHTML=filtered.length?filtered.map(item=>{const p=parts(item.targetAt),meta=categoryMeta(item),detail=itemDetail(item);return`<article class="countdown-item ${p.due?'is-due':''}" style="--countdown-category:${meta.color}"><div class="countdown-main"><span>${meta.label}${item.annual?say(' · Anual',' · Anual',' · Yearly'):''}</span><h3>${html(countdownEventName(item,language))}</h3><time>${dateLabel(item.targetAt)}</time>${detail?`<small class="countdown-detail">${html(detail)}</small>`:''}</div><div class="countdown-units">${p.due?'<strong>Es hoy</strong>':`<b>${p.days}<small>${p.days===1?say('día','dia','day'):say('días','dies','days')}</small></b><b>${pad(p.hours)}<small>horas</small></b><b>${pad(p.minutes)}<small>min</small></b>`}</div>${item.general?'':`<div class="countdown-controls"><button data-edit="${item.id}">Editar</button><button data-delete="${item.id}">Eliminar</button></div>`}</article>`}).join(''):'<div class="empty-alarms"><span>◇</span><h3>No hay acontecimientos en esta categoría</h3><p>Crea uno nuevo o cambia el filtro.</p></div>';
  if(!filtered.length&&query)list.innerHTML='<div class="empty-alarms"><span>⌕</span><h3>No hay coincidencias</h3><p>Prueba con otro nombre o cambia la categoría.</p></div>';
  $('#general-event-grid').innerHTML=generalCatalog().map(item=>`<label class="general-event"><span><b>${html(countdownEventName(item,language))}</b><small>${html(itemDetail(item))} · ${dateLabel(item.targetAt)}</small></span><input type="checkbox" data-default="${html(item.id)}" ${isGeneralEventEnabled(state,item.id)?'checked':''}/><i aria-hidden="true"></i></label>`).join('');
}

function syncFormVisibility(){const birthday=$('#event-category').value==='birthday',annual=$('#event-annual').checked,unknown=birthday&&annual&&$('#event-year-unknown').checked;$('#unknown-year-setting').hidden=!(birthday&&annual);$('#known-date-fields').hidden=unknown;$('#unknown-date-fields').hidden=!unknown;$('#event-date').required=!unknown;$('#event-day').required=unknown;$('#event-month').required=unknown}
function resetForm(){editingId=null;$('#countdown-form').reset();$('#event-category').value='birthday';$('#event-annual').checked=true;$('#event-time').value='00:00';$('#event-time-unknown').value='00:00';const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);$('#event-date').value=dateKey(tomorrow);$('#event-day').value=tomorrow.getDate();$('#event-month').value=tomorrow.getMonth()+1;$('#editor-title').textContent='Crear cuenta atrás';$('#save-countdown').textContent='Guardar cuenta atrás';$('#cancel-edit').hidden=true;$('#form-error').hidden=true;syncFormVisibility();render()}
function validMonthDay(month,day){const year=month===2&&day===29?2024:2025,date=new Date(year,month-1,day);return date.getMonth()===month-1&&date.getDate()===day}

$('#countdown-form').addEventListener('submit',event=>{event.preventDefault();const category=$('#event-category').value,annual=$('#event-annual').checked,unknown=category==='birthday'&&annual&&$('#event-year-unknown').checked,name=$('#event-name').value.trim();let year=null,month,day,time;if(unknown){month=Number($('#event-month').value);day=Number($('#event-day').value);time=$('#event-time-unknown').value||'00:00'}else{[year,month,day]=$('#event-date').value.split('-').map(Number);time=$('#event-time').value||'00:00'}if(!name||!month||!day||!validMonthDay(month,day)){const error=$('#form-error');error.textContent='Revisa el nombre y la fecha indicada.';error.hidden=false;return}const value=normalizeCountdownItem({id:editingId||crypto.randomUUID(),name,category,year,month,day,time,annual,yearKnown:!unknown,enabled:true,notifiedOccurrence:''});if(editingId){const index=state.personal.findIndex(item=>item.id===editingId);if(index>=0)state.personal[index]=value}else if(state.personal.length<COUNTDOWN_MAX)state.personal.push(value);save();resetForm()});

$('#countdown-list').addEventListener('click',event=>{const edit=event.target.closest('[data-edit]'),remove=event.target.closest('[data-delete]');if(edit){const item=state.personal.find(entry=>entry.id===edit.dataset.edit);if(!item)return;editingId=item.id;$('#event-name').value=item.name;$('#event-category').value=item.category;$('#event-annual').checked=item.annual;$('#event-year-unknown').checked=item.category==='birthday'&&item.yearKnown===false;$('#event-day').value=item.day;$('#event-month').value=item.month;$('#event-time-unknown').value=item.time;$('#event-time').value=item.time;$('#event-date').value=`${item.year||new Date().getFullYear()}-${pad(item.month)}-${pad(item.day)}`;$('#editor-title').textContent='Editar cuenta atrás';$('#save-countdown').textContent='Guardar cambios';$('#cancel-edit').hidden=false;syncFormVisibility();render();scrollTo({top:0,behavior:'smooth'})}if(remove){state.personal=state.personal.filter(item=>item.id!==remove.dataset.delete);save();if(editingId===remove.dataset.delete)resetForm();else render()}});
$('#general-event-grid').addEventListener('change',event=>{const id=event.target.dataset.default;if(!id)return;state.defaults[id]=event.target.checked;save();render()});
$('#event-category').addEventListener('change',()=>{const meta=categoryInfo($('#event-category').value);$('#event-annual').checked=meta.annual;$('#event-year-unknown').checked=false;syncFormVisibility()});
$('#event-annual').addEventListener('change',syncFormVisibility);$('#event-year-unknown').addEventListener('change',syncFormVisibility);$('#event-search').addEventListener('input',render);$('#event-filter').addEventListener('change',event=>{activeFilter=event.target.value;render()});$('#cancel-edit').addEventListener('click',resetForm);
$('#countdown-sound').checked=state.settings.soundEnabled!==false;$('#countdown-sound').addEventListener('change',event=>{state.settings.soundEnabled=event.target.checked;save()});
window.addEventListener('odin:calendar-updated',render);window.addEventListener('odin:countdowns-updated',()=>{state=readCountdownState();render()});window.addEventListener('storage',event=>{if(event.key==='odin-calendar-v1'||event.key==='odin-countdowns-v1'){state=readCountdownState();render()}});
resetForm();setInterval(render,30000);
