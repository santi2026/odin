import {localStorage} from '../profile-store.js?v=2';
import {LOCAL_HOLIDAY_SEED_VERSION,calendarLabel,calendarPeriodName,hasVerifiedAnnualCalendar,officialLocalPeriods,officialEventsForYear} from '/calendar-data.js?v=3';
import {categoryInfo,occurrenceForYear,personalEventsForDate,readCountdownState} from '/countdown-data.js?v=3&profiles=2';
import {language,locale,say} from '../language.js';

const STORAGE_KEY='odin-calendar-v1';
const defaults={colors:{spain:'#d8a63c',madrid:'#f3d36a',barcelona:'#4fb879',vacation:'#4f8de8',other:'#7c3aed',birthday:'#ef6f9d',saint:'#45b8b0',anniversary:'#a877e8',reminder:'#e58b45'},layers:{spain:true,madrid:true,barcelona:true,vacation:true,other:true,birthday:true,saint:true,anniversary:true,reminder:true},view:{startMonth:0,months:12},vacations:[],localHolidaySeedVersion:0};
let state=load(),countdownState=readCountdownState(),year=new Date().getFullYear(),selectedDate=null;
const grid=document.querySelector('#calendar-grid'),yearInput=document.querySelector('#year-input');
const monthFormat=new Intl.DateTimeFormat(locale,{month:'long'});
const weekdayFormat=new Intl.DateTimeFormat(locale,{weekday:'short'});
const weekdays=language==='es'?['L','M','X','J','V','S','D']:
  Array.from({length:7},(_,day)=>weekdayFormat.format(new Date(2026,0,5+day,12)));
function load(){try{const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)),vacations=Array.isArray(saved?.vacations)?saved.vacations:[],migrated={...defaults,...saved,colors:{...defaults.colors,...saved?.colors},layers:{...defaults.layers,...saved?.layers},view:{...defaults.view,...saved?.view},vacations};if((Number(saved?.localHolidaySeedVersion)||0)<LOCAL_HOLIDAY_SEED_VERSION){for(const period of officialLocalPeriods){if(!vacations.some(item=>item.type==='other'&&item.start===period.start&&item.end===period.end))vacations.push({...period})}migrated.localHolidaySeedVersion=LOCAL_HOLIDAY_SEED_VERSION;localStorage.setItem(STORAGE_KEY,JSON.stringify(migrated))}return migrated}catch{const initial=structuredClone(defaults);initial.vacations=officialLocalPeriods.map(period=>({...period}));initial.localHolidaySeedVersion=LOCAL_HOLIDAY_SEED_VERSION;localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));return initial}}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));window.dispatchEvent(new Event('odin:calendar-updated'))}
const key=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const parse=value=>{const [y,m,d]=value.split('-').map(Number);return new Date(y,m-1,d,12)};
const requestedDate=new URLSearchParams(location.search).get('date');if(/^\d{4}-\d{2}-\d{2}$/.test(requestedDate||'')){const requested=parse(requestedDate);if(key(requested)===requestedDate){year=requested.getFullYear();selectedDate=requestedDate;state.view={...state.view,startMonth:requested.getMonth()}}}
const html=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fmt=(date,options={})=>new Intl.DateTimeFormat(locale,options).format(date);
const monthHeading=date=>monthFormat.format(date).toLocaleUpperCase(locale);
const eventsForYear=officialEventsForYear;
const periodType=item=>item.type==='other'?'other':'vacation';
const periodLabel=type=>type==='other'?say('Otros','Altres','Other'):say('Vacaciones','Vacances','Holidays');
const layerLabel=layer=>({
  spain:calendarLabel('España',language),madrid:'Madrid',barcelona:'Barcelona',
  vacation:periodLabel('vacation'),other:periodLabel('other'),
})[layer]??calendarLabel(categoryInfo(layer).label,language);
const dayColorPriority=['vacation','spain','barcelona','madrid','other','birthday','saint','anniversary','reminder'];
function vacationOn(dateKey,respectLayers=false){return state.vacations.filter(item=>dateKey>=item.start&&dateKey<=item.end&&(!respectLayers||state.layers[periodType(item)]!==false))}
function personalOn(dateKey,respectLayers=false){return personalEventsForDate(countdownState,dateKey,{language,birthdayPrefix:true}).filter(item=>!respectLayers||state.layers[item.category]!==false)}
function applyColors(){for(const [name,color] of Object.entries(state.colors)){document.documentElement.style.setProperty(`--cal-${name}`,color);const picker=document.querySelector(`[data-picker="${name}"]`);if(picker)picker.value=color}for(const input of document.querySelectorAll('[data-layer]'))input.checked=state.layers[input.dataset.layer]!==false}
function yearSummary(value){
  const leap=new Date(value,1,29).getMonth()===1;
  const label=leap?say('Año bisiesto','Any de traspàs','Leap year'):say('Año común','Any comú','Common year');
  const days=leap?366:365;
  return say(`${label} · ${days} días`,`${label} · ${days} dies`,`${label} · ${days} days`);
}
function viewPeriod(){const start=new Date(year,state.view.startMonth,1,12),end=new Date(year,state.view.startMonth+state.view.months,0,12);return{start,end}}
function render(){
  countdownState=readCountdownState();yearInput.value=year;document.querySelector('#start-month').value=state.view.startMonth;document.querySelector('#months-count').value=state.view.months;
  const period=viewPeriod(),months=state.view.months;
  document.querySelector('#start-year-label').textContent=year;
  document.querySelector('#year-description').textContent=`(${yearSummary(year)})`;
  const monthUnit=months===1?say('mes','mes','month'):say('meses','mesos','months');
  document.querySelector('#period-range').textContent=`${fmt(period.start,{month:'long',year:'numeric'})} — ${fmt(period.end,{month:'long',year:'numeric'})} · ${months} ${monthUnit}`;
  const missingYears=[];
  for(let value=period.start.getFullYear();value<=period.end.getFullYear();value++)if(!hasVerifiedAnnualCalendar(value))missingYears.push(String(value));
  const coverageNote=document.querySelector('#calendar-coverage-note');
  coverageNote.hidden=!missingYears.length;
  if(missingYears.length){
    const yearsText=new Intl.ListFormat(locale).format(missingYears);
    coverageNote.textContent=say(
      `${yearsText}: se muestran los festivos fijos. Las fechas móviles y trasladadas se añadirán al confirmar el calendario oficial. Los festivos municipales de Barcelona y Madrid se gestionan en Otros.`,
      `${yearsText}: es mostren els festius fixos. Les dates mòbils i traslladades s’afegiran quan es confirmi el calendari oficial. Els festius municipals de Barcelona i Madrid es gestionen a Altres.`,
      `${yearsText}: fixed public holidays are shown. Movable and observed dates will be added when the official calendar is confirmed. Manage local holidays for Barcelona and Madrid under Other.`,
    );
  }
  grid.innerHTML='';let renderedYear=null;
  for(let index=0;index<state.view.months;index++){
    const monthDate=new Date(year,state.view.startMonth+index,1,12),displayYear=monthDate.getFullYear(),month=monthDate.getMonth();
    if(displayYear!==renderedYear){
      const yearHeader=document.createElement('header');
      yearHeader.className='calendar-year-divider';
      yearHeader.innerHTML=`<strong>${say('Año','Any','Year')} ${displayYear}</strong><span>${yearSummary(displayYear)}</span>`;
      grid.append(yearHeader);
      renderedYear=displayYear;
    }
    const events=eventsForYear(displayYear),article=document.createElement('article');article.className='calendar-month';const head=document.createElement('h2');head.textContent=monthHeading(monthDate);article.append(head);const week=document.createElement('div');week.className='calendar-weekdays';week.innerHTML=weekdays.map(day=>`<span>${day}</span>`).join('');article.append(week);const days=document.createElement('div');days.className='calendar-days';let offset=(new Date(displayYear,month,1).getDay()+6)%7;for(let i=0;i<offset;i++)days.insertAdjacentHTML('beforeend','<span class="empty"></span>');const count=new Date(displayYear,month+1,0).getDate();for(let day=1;day<=count;day++){const date=new Date(displayYear,month,day,12),dateKey=key(date),dayEvents=events.filter(item=>item.date===dateKey&&state.layers[item.layer]!==false),periods=vacationOn(dateKey,true),personal=personalOn(dateKey,true),presentTypes=new Set([...dayEvents.map(item=>item.layer),...periods.map(periodType),...personal.map(item=>item.category)]),orderedTypes=dayColorPriority.filter(type=>presentTypes.has(type)),button=document.createElement('button');button.type='button';button.className='calendar-day';button.dataset.date=dateKey;button.innerHTML=`<b>${day}</b><span class="day-marks">${orderedTypes.map(type=>`<i style="--mark:${state.colors[type]}"></i>`).join('')}</span>`;if(date.getDay()===0||date.getDay()===6)button.classList.add('weekend');if(dateKey===key(new Date()))button.classList.add('today');if(selectedDate===dateKey)button.classList.add('selected');if(orderedTypes.length){button.classList.add('has-day-background');button.style.setProperty('--day-bg',state.colors[orderedTypes[0]])}button.addEventListener('click',()=>selectDay(dateKey));days.append(button)}article.append(days);grid.append(article)
  }
  renderVacations();if(selectedDate)showDetail(selectedDate)
}
function openPanel(){const panel=document.querySelector('#calendar-side-panel');panel.hidden=false;document.querySelector('#calendar-workspace').classList.add('panel-open')}
function closePanel(){document.querySelector('#calendar-side-panel').hidden=true;document.querySelector('#calendar-workspace').classList.remove('panel-open')}
function selectDay(dateKey){selectedDate=dateKey;openPanel();showDetail(dateKey);render()}
function showDetail(dateKey){
  const date=parse(dateKey);
  const events=eventsForYear(date.getFullYear()).filter(item=>item.date===dateKey);
  const dayOfYear=Math.floor((date-new Date(date.getFullYear(),0,0))/86400000);
  const entries=[
    ...events.map(item=>`<span style="--event-color:${state.colors[item.layer]}"><b>${html(calendarLabel(item.name,language))}</b><small>${html(calendarLabel(item.type,language))} · ${layerLabel(item.layer)}</small></span>`),
    ...vacationOn(dateKey,true).map(item=>`<span style="--event-color:${state.colors[periodType(item)]}"><b>${html(calendarPeriodName(item,language))}</b><small>${periodLabel(periodType(item))}</small></span>`),
    ...personalOn(dateKey,true).map(item=>`<span style="--event-color:${state.colors[item.category]}"><b>${html(item.name)}</b><small>${layerLabel(item.category)}${item.detail?` · ${html(item.detail)}`:''}</small></span>`),
  ];
  document.querySelector('#date-detail').innerHTML=`<p class="eyebrow">FECHA SELECCIONADA</p><h2>${fmt(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h2><p>Día ${dayOfYear} del año · semana ${weekNumber(date)}</p><div class="date-events">${entries.length?entries.join(''):'<span><b>Sin acontecimientos para esta fecha</b></span>'}</div><div class="date-detail-actions"><button id="set-vacation-start" type="button">Usar como inicio</button><button id="set-vacation-end" type="button">Usar como final</button></div>`;
  document.querySelector('#set-vacation-start').addEventListener('click',()=>{vacationStart.value=dateKey;vacationEnd.min=dateKey;clearPeriodFeedback()});
  document.querySelector('#set-vacation-end').addEventListener('click',()=>{vacationEnd.value=dateKey;clearPeriodFeedback()});
}
function weekNumber(date){const value=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()));value.setUTCDate(value.getUTCDate()+4-(value.getUTCDay()||7));return Math.ceil((((value-new Date(Date.UTC(value.getUTCFullYear(),0,1)))/86400000)+1)/7)}
function renderVacations(){const list=document.querySelector('#vacation-list'),periods=[...state.vacations].sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end)||calendarPeriodName(a,language).localeCompare(calendarPeriodName(b,language),locale));document.querySelector('#vacation-count').textContent=periods.length;list.innerHTML=periods.length?periods.map(item=>{const type=periodType(item),name=html(calendarPeriodName(item,language));return`<div class="period-item" data-period-type="${type}"><span style="--vacation-color:${state.colors[type]}"></span><p><em>${periodLabel(type)}</em><b>${name}</b><small>${fmt(parse(item.start),{day:'2-digit',month:'short',year:'numeric'})} → ${fmt(parse(item.end),{day:'2-digit',month:'short',year:'numeric'})}</small></p><div class="period-actions"><button type="button" data-edit="${item.id}">Editar</button><button type="button" data-delete="${item.id}" aria-label="Eliminar ${name}">×</button></div></div>`}).join(''):'<p class="empty-vacations">Todavía no has marcado periodos.</p>';for(const button of list.querySelectorAll('[data-delete]'))button.addEventListener('click',()=>{state.vacations=state.vacations.filter(item=>item.id!==button.dataset.delete);save();render()});for(const button of list.querySelectorAll('[data-edit]'))button.addEventListener('click',()=>loadPeriodIntoForm(state.vacations.find(item=>item.id===button.dataset.edit)))}
function addVacation(name,start,end,type){state.vacations.push({id:crypto.randomUUID(),name:name||periodLabel(type),start,end,type});state.vacations.sort((a,b)=>a.start.localeCompare(b.start));save()}
const vacationForm=document.querySelector('#vacation-form'),vacationType=document.querySelector('#vacation-type'),vacationName=document.querySelector('#vacation-name'),vacationStart=document.querySelector('#vacation-start'),vacationEnd=document.querySelector('#vacation-end'),vacationError=document.querySelector('#vacation-form-error'),vacationCopyNote=document.querySelector('#vacation-copy-note'),vacationSubmit=vacationForm.querySelector('[type="submit"]');
const vacationStatus=document.querySelector('#vacation-status');
let nameSuggested=true;
vacationName.value=periodLabel(vacationType.value);
function clearPeriodFeedback(){vacationError.hidden=true;vacationStatus.textContent=''}
function loadPeriodIntoForm(item){
  if(!item)return;
  vacationType.value=periodType(item);
  vacationName.value=item.name;
  nameSuggested=false;
  vacationStart.value=item.start;
  vacationEnd.value=item.end;
  vacationEnd.min=item.start;
  clearPeriodFeedback();
  vacationCopyNote.hidden=false;
  vacationSubmit.textContent='Guardar como nuevo';
  vacationForm.scrollIntoView({behavior:'smooth',block:'nearest'});
  vacationName.focus();
}
function resetVacationForm(){
  vacationForm.reset();
  vacationType.value='vacation';
  vacationName.value=periodLabel('vacation');
  nameSuggested=true;
  vacationEnd.min=vacationStart.min;
  vacationCopyNote.hidden=true;
  vacationSubmit.textContent='Añadir periodo';
}
vacationType.addEventListener('change',()=>{
  if(nameSuggested||!vacationName.value.trim()){
    vacationName.value=periodLabel(vacationType.value);
    nameSuggested=true;
  }
  clearPeriodFeedback();
});
vacationName.addEventListener('input',()=>{nameSuggested=false;clearPeriodFeedback()});
vacationStart.addEventListener('change',()=>{vacationEnd.min=vacationStart.value||vacationStart.min;clearPeriodFeedback()});
vacationEnd.addEventListener('change',clearPeriodFeedback);
vacationForm.addEventListener('submit',event=>{
  event.preventDefault();
  const start=vacationStart.value,end=vacationEnd.value,name=vacationName.value.trim(),type=vacationType.value==='other'?'other':'vacation';
  clearPeriodFeedback();
  let message='';
  if(!start||!end)message=say('Indica la fecha de inicio y la fecha final.','Indica la data d’inici i la data final.','Enter a start date and an end date.');
  else if(end<start)message=say('La fecha final no puede ser anterior a la fecha de inicio.','La data final no pot ser anterior a la data d’inici.','The end date must be on or after the start date.');
  else if(!vacationStart.validity.valid||!vacationEnd.validity.valid){
    message=say('Elige fechas entre 1900 y 2200.','Tria dates entre el 1900 i el 2200.','Choose dates between 1900 and 2200.');
  }
  if(message){
    vacationError.textContent=message;
    vacationError.hidden=false;
    (!start||!vacationStart.validity.valid?vacationStart:vacationEnd).focus();
    return;
  }
  addVacation(name,start,end,type);
  resetVacationForm();
  render();
  vacationStatus.textContent=say('Periodo guardado.','Període desat.','Period saved.');
});
for(const input of document.querySelectorAll('[data-layer]'))input.addEventListener('change',()=>{state.layers[input.dataset.layer]=input.checked;save();render()});for(const picker of document.querySelectorAll('[data-picker]'))picker.addEventListener('input',()=>{state.colors[picker.dataset.picker]=picker.value;applyColors();save();render()});
document.querySelector('#reset-colors').addEventListener('click',()=>{state.colors={...defaults.colors};applyColors();save();render()});document.querySelector('#prev-year').addEventListener('click',()=>{year--;render()});document.querySelector('#next-year').addEventListener('click',()=>{year++;render()});document.querySelector('#current-year').addEventListener('click',()=>{year=new Date().getFullYear();render()});yearInput.addEventListener('change',()=>{year=Math.min(2200,Math.max(1900,Number(yearInput.value)||new Date().getFullYear()));render()});
document.querySelector('#start-month').addEventListener('change',event=>{state.view.startMonth=Math.min(11,Math.max(0,Number(event.target.value)||0));save();render()});
document.querySelector('#months-count').addEventListener('change',event=>{state.view.months=Math.min(36,Math.max(1,Number(event.target.value)||12));save();render()});
const excelDialog=document.querySelector('#excel-layout-dialog');
const excelLayouts=excelDialog.querySelectorAll('[data-excel-columns]');
document.querySelector('#export-excel').addEventListener('click',()=>{
  for(const button of excelLayouts){
    const rows=Math.ceil(state.view.months/Number(button.dataset.excelColumns));
    const unit=rows===1?say('fila','fila','row'):say('filas','files','rows');
    button.querySelector('small').textContent=`${rows} ${unit}`;
  }
  excelDialog.showModal();
});
for(const button of excelLayouts)button.addEventListener('click',()=>{excelDialog.close();exportExcel(Number(button.dataset.excelColumns))});
document.querySelector('#calendar-panel-close').addEventListener('click',closePanel);
function exportExcel(columns=3){
  const period=viewPeriod(),startKey=key(period.start),endKey=key(period.end),events=[];
  for(let value=period.start.getFullYear();value<=period.end.getFullYear();value++)events.push(...eventsForYear(value).filter(event=>event.date>=startKey&&event.date<=endKey));
  const rows=[say(['Fecha','Día','Mes','Año','Nombre','Tipo','Ámbito'],
    ['Data','Dia','Mes','Any','Nom','Tipus','Àmbit'],
    ['Date','Day','Month','Year','Name','Type','Scope'])];
  for(const event of events){
    const eventDate=parse(event.date);
    rows.push([event.date,fmt(eventDate,{weekday:'long'}),fmt(eventDate,{month:'long'}),eventDate.getFullYear(),calendarLabel(event.name,language),calendarLabel(event.type,language),event.layer]);
  }
  for(let value=period.start.getFullYear();value<=period.end.getFullYear();value++)for(const item of readCountdownState().personal){
    const occurrence=occurrenceForYear(item,value);
    if(occurrence&&occurrence.dateKey>=startKey&&occurrence.dateKey<=endKey){
      const eventDate=parse(occurrence.dateKey);
      rows.push([occurrence.dateKey,fmt(eventDate,{weekday:'long'}),fmt(eventDate,{month:'long'}),value,item.name,layerLabel(item.category),'Personal']);
    }
  }
  const vacations=[say(['Tipo','Nombre','Inicio','Final','Días'],
    ['Tipus','Nom','Inici','Final','Dies'],
    ['Type','Name','Start','End','Days'])];
  for(const item of state.vacations.filter(item=>item.end>=startKey&&item.start<=endKey).sort((a,b)=>a.start.localeCompare(b.start))){
    vacations.push([periodLabel(periodType(item)),calendarPeriodName(item,language),item.start,item.end,Math.round((parse(item.end)-parse(item.start))/86400000)+1]);
  }
  const configuration=[
    say(['Vista','Valor'],['Vista','Valor'],['View','Value']),
    [say('Año inicial','Any inicial','Start year'),year],
    [say('Mes inicial','Mes inicial','Start month'),fmt(period.start,{month:'long'})],
    [say('Número de meses','Nombre de mesos','Number of months'),state.view.months],
    [],
    say(['Capa','Visible','Color'],['Capa','Visible','Color'],['Layer','Visible','Colour']),
    ...Object.keys(state.colors).map(name=>[name,state.layers[name]!==false?say('Sí','Sí','Yes'):'No',state.colors[name]]),
  ];
  downloadWorkbook([
    buildCalendarSheet(columns),
    {name:say('Datos','Dades','Data'),rows},
    {name:say('Periodos','Períodes','Periods'),rows:vacations},
    {name:say('Configuración','Configuració','Settings'),rows:configuration},
  ],`odin-calendario-${startKey.slice(0,7)}-${endKey.slice(0,7)}.xlsx`);
}
function buildCalendarSheet(columns){
  const rows=[],merges=[],rowHeights={},widths=[],period=viewPeriod(),blockWidth=8,totalColumns=columns*7+(columns-1),dayWidth=columns===1?18:columns===2?15:columns===3?13:11;
  const calendar=calendarLabel('Calendario',language),firstYear=period.start.getFullYear(),lastYear=period.end.getFullYear();
  const title=`${calendar} ${firstYear===lastYear?firstYear:`${firstYear}–${lastYear}`}`;
  const put=(row,col,value,style=0)=>{rows[row]??=[];rows[row][col]={value,style}};
  put(0,0,title,1);merges.push(`A1:${column(totalColumns-1)}1`);rowHeights[0]=34;
  const legend=['vacation','spain','barcelona','madrid','other'].map(layerLabel).concat(say('Personales','Personals','Personal'));
  put(1,0,`${fmt(period.start,{month:'long',year:'numeric'})} - ${fmt(period.end,{month:'long',year:'numeric'})} · ${legend.join(' · ')}`,10);merges.push(`A2:${column(totalColumns-1)}2`);rowHeights[1]=22;
  for(let c=0;c<totalColumns;c++)widths[c]=(c+1)%blockWidth===0?2:dayWidth;
  for(let index=0;index<state.view.months;index++){
    const monthDate=new Date(year,state.view.startMonth+index,1,12),displayYear=monthDate.getFullYear(),month=monthDate.getMonth(),events=eventsForYear(displayYear),baseRow=3+Math.floor(index/columns)*9,baseCol=(index%columns)*blockWidth;
    put(baseRow,baseCol,`${monthHeading(monthDate)} ${displayYear}`,2);merges.push(`${column(baseCol)}${baseRow+1}:${column(baseCol+6)}${baseRow+1}`);rowHeights[baseRow]=24;
    weekdays.forEach((day,index)=>put(baseRow+1,baseCol+index,day,3));rowHeights[baseRow+1]=20;
    const offset=(new Date(displayYear,month,1).getDay()+6)%7,count=new Date(displayYear,month+1,0).getDate();
    for(let day=1;day<=count;day++){
      const date=new Date(displayYear,month,day,12),dateKey=key(date),position=offset+day-1,row=baseRow+2+Math.floor(position/7),col=baseCol+position%7,dayEvents=events.filter(item=>item.date===dateKey),vacations=vacationOn(dateKey),personal=personalOn(dateKey);
      const names=[...dayEvents.map(item=>calendarLabel(item.name,language)),...vacations.map(item=>calendarPeriodName(item,language)),...personal.map(item=>item.name)];
      const label=names.length?`${day}\n${names.join(' / ')}`:String(day);
      let style=date.getDay()===0||date.getDay()===6?5:4;
      const presentTypes=new Set([...dayEvents.map(item=>item.layer),...vacations.map(periodType),...personal.map(item=>item.category)]),backgroundType=dayColorPriority.find(type=>presentTypes.has(type)),styleByType={vacation:9,spain:6,barcelona:8,madrid:7,other:11,birthday:11,saint:11,anniversary:11,reminder:11};
      if(backgroundType)style=styleByType[backgroundType];
      put(row,col,label,style);rowHeights[row]=36;
    }
  }
  return{name:calendar,rows,merges,rowHeights,widths,landscape:true}
}
function downloadWorkbook(sheets,filename){
  const files={},esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
  files['[Content_Types].xml']=`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  files['_rels/.rels']=`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  files['xl/workbook.xml']=`<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet,i)=>`<sheet name="${esc(sheet.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels']=`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  files['xl/styles.xml']=workbookStyles();
  sheets.forEach((sheet,i)=>{
    const cols=sheet.widths?.length?`<cols>${sheet.widths.map((width,c)=>`<col min="${c+1}" max="${c+1}" width="${width}" customWidth="1"/>`).join('')}</cols>`:'';
    const data=sheet.rows.map((row,r)=>`<row r="${r+1}"${sheet.rowHeights?.[r]?` ht="${sheet.rowHeights[r]}" customHeight="1"`:''}>${(row||[]).map((raw,c)=>{if(raw===undefined)return'';const cell=raw&&typeof raw==='object'&&'value'in raw?raw:{value:raw,style:0};return`<c r="${column(c)}${r+1}" t="inlineStr"${cell.style?` s="${cell.style}"`:''}><is><t xml:space="preserve">${esc(cell.value)}</t></is></c>`}).join('')}</row>`).join('');
    const merges=sheet.merges?.length?`<mergeCells count="${sheet.merges.length}">${sheet.merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`:'';
    files[`xl/worksheets/sheet${i+1}.xml`]=`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews>${cols}<sheetData>${data}</sheetData>${merges}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>${sheet.landscape?'<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>':''}</worksheet>`
  });
  const blob=zipStore(files),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function workbookStyles(){return`<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="22"/><color rgb="FFF1C76F"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FF182033"/><name val="Calibri"/></font></fonts><fills count="10"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B111E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF172238"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1C76F"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD8A63C"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3D36A"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4FB879"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4F8DE8"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF7C3AED"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FF41516D"/></left><right style="thin"><color rgb="FF41516D"/></right><top style="thin"><color rgb="FF41516D"/></top><bottom style="thin"><color rgb="FF41516D"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="3" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`}
function column(index){let value='';for(index++;index;index=Math.floor((index-1)/26))value=String.fromCharCode(65+(index-1)%26)+value;return value}
function crc32(bytes){let crc=-1;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return(crc^-1)>>>0}
function zipStore(files){const enc=new TextEncoder(),parts=[],central=[];let offset=0;for(const [name,text] of Object.entries(files)){const n=enc.encode(name),data=enc.encode(text),crc=crc32(data),local=new Uint8Array(30+n.length);const v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);local.set(n,30);parts.push(local,data);const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);central.push(c);offset+=local.length+data.length}const centralSize=central.reduce((sum,item)=>sum+item.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
window.addEventListener('odin:countdowns-updated',render);window.addEventListener('storage',event=>{if(event.key==='odin-countdowns-v1')render()});
applyColors();render();if(selectedDate)openPanel();
