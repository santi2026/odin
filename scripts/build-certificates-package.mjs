import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createZip} from '../preview-json-studio/json-studio-core.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dist=resolve(root,'dist'),folder=resolve(dist,'preview-certificates');
await mkdir(resolve(folder,'local-source'),{recursive:true});
const engine=await readFile(resolve(root,'experiments/certificates/probe-core.mjs'),'utf8');
const server=(await readFile(resolve(root,'experiments/certificates/local-server.mjs'),'utf8')).replace("new URL('../../dist/',import.meta.url)","new URL('../web/',import.meta.url)");
const launcher='@echo off\r\ncd /d "%~dp0"\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n echo Instala Node.js LTS desde https://nodejs.org/en/download y vuelve a abrir este lanzador.\r\n pause\r\n exit /b 1\r\n)\r\necho Deja esta ventana abierta mientras utilizas el motor.\r\necho Abre http://127.0.0.1:4178/preview-certificates/?mode=local\r\nnode "motor/local-server.mjs"\r\npause\r\n';
const readme=`MOTOR LOCAL DE CERTIFICADOS — ODÍN

Requisitos: Node.js LTS 22 o posterior y conexión a Internet. No requiere npm install, servicios de pago, una cuenta de Cloudflare ni descargar el resto de ODÍN. Ejecutar Node normalmente no necesita administrador. Instalarlo puede requerir autorización en equipos gestionados.

1. Descomprime TODO el ZIP en una carpeta.
2. Windows: abre Iniciar motor.cmd. macOS, Linux o terminal: entra en la carpeta y ejecuta:
   node motor/local-server.mjs
3. Deja esa ventana abierta y visita:
   http://127.0.0.1:4178/preview-certificates/?mode=local
4. En Avanzado · ejecución local pulsa Activar motor y consulta tus dominios.
5. Parar motor cancela las consultas y desactiva nuevos análisis. El servicio local queda escuchando para reactivarlo. Para cerrar TODO, pulsa Ctrl+C en la terminal o cierra la ventana.

El enlace abre la pantalla: no inicia un programa cerrado. No hay un servicio instalado al arrancar Windows ni permisos persistentes. No abras puertos ni compartas el servicio en tu red. Solo escucha en 127.0.0.1; valida Host/Origin y solo consulta dominios públicos HTTPS. El modo online usa Domainee; el modo local conecta directamente a cada dominio.

Los archivos motor/probe-core.mjs y motor/local-server.mjs contienen el código completo del motor y del servicio. Puedes abrirlos con un editor o leerlos desde la pestaña local. Los certificados públicos no contienen claves privadas. El motor lee también certificados inválidos para diagnosticar el error y lo indica en el informe. No valida revocación en tiempo real ni garantiza la confianza futura de Chrome. Nada se guarda automáticamente.

Si node no se reconoce, instala Node y vuelve a abrir la terminal. Si el puerto 4178 está ocupado, utiliza el servicio que ya está abierto o cierra la copia anterior. Un cortafuegos corporativo puede requerir permiso para las conexiones salientes a las webs.
`;
const files=[{name:'motor/probe-core.mjs',content:engine},{name:'motor/local-server.mjs',content:server},{name:'Iniciar motor.cmd',content:launcher},{name:'LEEME.txt',content:readme}];
const assets=['preview-certificates/index.html','preview-certificates/certificates.js','preview-certificates/certificates-core.js','preview-certificates/certificates.css','preview-certificates/example-report.json','preview-web-extractor/extractor-core.js','preview-web-extractor/extractor.css','src/styles/global.css','theme.js','theme.css','theme-light/preview-certificates.css','logo.ico'];
for(const asset of assets){let content=await readFile(resolve(dist,asset));if(asset.endsWith('index.html'))content=Buffer.from(content.toString('utf8').replace(/<script type="module" src="\/(global-timer|time-center)\.js[^>]*><\/script>/g,'').replaceAll('href="/preview-home/"','href="/preview-certificates/?mode=local"').replace('href="/preview-home/#herramientas"','href="https://odin.santiagosanz.info/preview-home/#herramientas"').replace('<link rel="stylesheet" href="/master-alert.css?v=3" data-master-alert-style>',''));files.push({name:'web/'+asset,content});}
for(const [name,content] of [['probe-core.mjs',engine],['local-server.mjs',server],['launcher.cmd',launcher]]){await writeFile(resolve(folder,'local-source',name+'.txt'),content,'utf8');files.push({name:'web/preview-certificates/local-source/'+name+'.txt',content});}
const zip=createZip(files);await writeFile(resolve(folder,'motor-local-certificados.zip'),zip);await writeFile(resolve(folder,'motor-local-certificados.sha256'),createHash('sha256').update(zip).digest('hex')+'  motor-local-certificados.zip\n');
console.log('CERTIFICATES_PACKAGE='+files.length+' archivos · '+zip.length+' bytes');
