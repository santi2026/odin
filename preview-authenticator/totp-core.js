const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const PERIOD=30;
export function decodeSecret(input){
  if(typeof input!=='string'||input.length>2048)throw new Error('La clave es demasiado larga.');
  const text=input.replace(/\s/g,'').toUpperCase();
  if(!/^[A-Z2-7]+={0,6}$/.test(text))throw new Error('Introduce la clave de configuración Base32: letras A–Z y números 2–7. No es la contraseña de tu cuenta.');
  const raw=text.replace(/=+$/,''),remainder=raw.length%8;
  if(![0,2,4,5,7].includes(remainder)||(text.includes('=')&&text.length%8!==0))throw new Error('La clave parece incompleta. Revisa todos sus caracteres.');
  let buffer=0,bits=0;const bytes=[];
  for(const char of raw){buffer=(buffer<<5)|alphabet.indexOf(char);bits+=5;if(bits>=8){bits-=8;bytes.push((buffer>>>bits)&255);buffer&=(1<<bits)-1;}}
  if(!bytes.length||buffer!==0)throw new Error('La clave no tiene una codificación Base32 válida.');
  return Uint8Array.from(bytes);
}
export function parseSecret(input){
  const text=String(input||'').trim();
  if(!text)throw new Error('Introduce la clave secreta que te proporciona el servicio.');
  if(text.length>2048)throw new Error('La clave es demasiado larga.');
  if(/^otpauth:/i.test(text)){
    let uri;try{uri=new URL(text);}catch{throw new Error('El enlace de configuración no es válido.');}
    if(uri.protocol!=='otpauth:'||uri.hostname!=='totp')throw new Error('Solo se admiten claves TOTP basadas en tiempo.');
    for(const name of ['secret','digits','period','algorithm'])if(uri.searchParams.getAll(name).length>1)throw new Error('El enlace contiene parámetros repetidos.');
    if((uri.searchParams.get('algorithm')||'SHA1').toUpperCase()!=='SHA1'||(uri.searchParams.get('digits')||'6')!=='6'||(uri.searchParams.get('period')||'30')!=='30')throw new Error('Esta herramienta admite TOTP de 6 dígitos, SHA-1 y 30 segundos. Este enlace utiliza otra configuración.');
    return decodeSecret(uri.searchParams.get('secret')||'');
  }
  return decodeSecret(text);
}
export async function prepareSecret(input,subtle=globalThis.crypto?.subtle){
  if(!subtle)throw new Error('Este navegador necesita una conexión HTTPS para generar el código.');
  const bytes=parseSecret(input);
  try{return await subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-1'},false,['sign']);}finally{bytes.fill(0);}
}
export function timing(now=Date.now()){
  if(!Number.isSafeInteger(now)||now<0)throw new Error('La hora del dispositivo no es válida.');
  const counter=Math.floor(now/1000/PERIOD),remaining=PERIOD-(now/1000%PERIOD);
  return {counter,remaining,seconds:Math.ceil(remaining)};
}
export async function generateCode(key,now=Date.now(),subtle=globalThis.crypto?.subtle){
  const {counter}=timing(now),message=new Uint8Array(8);
  new DataView(message.buffer).setBigUint64(0,BigInt(counter));
  const signature=new Uint8Array(await subtle.sign('HMAC',key,message)),offset=signature.at(-1)&15;
  const value=((signature[offset]&127)<<24)|(signature[offset+1]<<16)|(signature[offset+2]<<8)|signature[offset+3];
  return String(value%1_000_000).padStart(6,'0');
}
