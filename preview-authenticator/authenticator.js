import {prepareSecret,generateCode,timing} from './totp-core.js';
const $=selector=>document.querySelector(selector),secret=$('#totp-secret'),code=$('#totp-code'),status=$('#totp-status'),copyStatus=$('#totp-copy-status'),copy=$('#totp-copy'),generate=$('#totp-generate'),remaining=$('#totp-remaining'),bar=$('#totp-progress');
let key=null,token='',revision=0,lastCounter=-1,busy=false,pasteRequest=0;
function empty(){copyStatus.textContent='';key=null;token='';lastCounter=-1;code.textContent='••• •••';copy.disabled=true;remaining.textContent='El código cambia cada 30 segundos';bar.value=0;}
function clear(){revision++;secret.value='';secret.type='password';$('#totp-reveal').textContent='Mostrar';$('#totp-reveal').setAttribute('aria-pressed','false');empty();status.textContent='';$('#totp-demo-note').hidden=true;generate.disabled=false;}
function invalidate(){revision++;empty();status.textContent='';$('#totp-demo-note').hidden=true;generate.disabled=false;}
secret.addEventListener('input',invalidate);
$('#totp-paste').addEventListener('click',async()=>{
  const version=revision,request=++pasteRequest;
  try{
    const text=await navigator.clipboard.readText();
    if(version!==revision||request!==pasteRequest)return;
    if(!text.trim()){status.textContent='El portapapeles no contiene texto.';secret.focus();return;}
    if(text.length>2048){status.textContent='El texto es demasiado largo para una clave de configuración.';return;}
    secret.value=text.trim();secret.type='password';$('#totp-reveal').textContent='Mostrar';$('#totp-reveal').setAttribute('aria-pressed','false');invalidate();secret.focus();status.textContent='Clave pegada. Pulsa Generar código.';
  }catch{if(version===revision&&request===pasteRequest){status.textContent='No se pudo acceder al portapapeles. Pega la clave en el campo con Ctrl+V o con la opción Pegar de tu dispositivo.';secret.focus();}}
});
$('#totp-form').addEventListener('submit',async event=>{
  event.preventDefault();const version=++revision;empty();status.textContent='';generate.disabled=true;
  try{const imported=await prepareSecret(secret.value);if(version!==revision)return;key=imported;await tick();}
  catch(error){if(version===revision){empty();status.textContent=error.message||'No se pudo generar el código.';}}
  finally{if(version===revision)generate.disabled=false;}
});
async function tick(){
  if(!key||busy)return;
  busy=true;const version=revision,currentKey=key;
  try{
    const time=timing();
    if(time.counter!==lastCounter){copyStatus.textContent='';token='';copy.disabled=true;code.textContent='••• •••';const next=await generateCode(currentKey);if(version!==revision)return;if(timing().counter!==time.counter)return;token=next;lastCounter=time.counter;code.textContent=next.slice(0,3)+' '+next.slice(3);copy.disabled=false;}
    const current=timing();remaining.textContent=`Se renueva en ${current.seconds} s`;bar.value=current.remaining;
  }catch{if(version===revision){empty();status.textContent='No se pudo actualizar el código. Revisa la hora del dispositivo y vuelve a generar.';}}
  finally{busy=false;}
}
copy.addEventListener('click',async()=>{
  if(!token||!key)return;
  if(timing().counter!==lastCounter){await tick();if(!token)return;}
  const version=revision;
  try{await navigator.clipboard.writeText(token);if(version===revision)copyStatus.textContent='Código copiado.';}catch{if(version===revision)copyStatus.textContent='No se pudo copiar. Selecciona los seis dígitos y cópialos manualmente.';}
});
$('#totp-clear').addEventListener('click',()=>{clear();secret.focus();});
$('#totp-reveal').addEventListener('click',()=>{const show=secret.type==='password';secret.type=show?'text':'password';$('#totp-reveal').textContent=show?'Ocultar':'Mostrar';$('#totp-reveal').setAttribute('aria-pressed',String(show));});
$('#totp-example').addEventListener('click',()=>{clear();secret.value='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';$('#totp-demo-note').hidden=false;$('#totp-form').requestSubmit();});
window.addEventListener('pagehide',clear);window.addEventListener('pageshow',event=>{if(event.persisted)clear();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void tick();});
clear();window.setInterval(()=>void tick(),250);
