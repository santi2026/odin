import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createZip} from '../preview-json-studio/json-studio-core.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dist=resolve(root,'dist'),folder=resolve(dist,'preview-certificates');
await mkdir(resolve(folder,'local-source'),{recursive:true});
const engine=await readFile(resolve(root,'experiments/certificates/probe-core.mjs'),'utf8');
const pqc=(await readFile(resolve(root,'experiments/certificates/pqc-probe.mjs'),'utf8')).replace('../../preview-certificates/certificates-core.js','../web/preview-certificates/certificates-core.js');
const server=(await readFile(resolve(root,'experiments/certificates/local-server.mjs'),'utf8')).replace("new URL('../../dist/',import.meta.url)","new URL('../web/',import.meta.url)");
const launcher='@echo off\r\ncd /d "%~dp0"\r\nwhere node >nul 2>nul\r\nif errorlevel 1 (\r\n echo Instala Node.js LTS desde https://nodejs.org/en/download y vuelve a abrir este lanzador.\r\n pause\r\n exit /b 1\r\n)\r\necho Deja esta ventana abierta mientras utilizas el motor.\r\necho Abre http://127.0.0.1:4178/preview-certificates/?mode=local\r\nnode "motor/local-server.mjs"\r\npause\r\n';
const readme=`MOTOR LOCAL DE CERTIFICADOS — ODÍN

Requisitos: Node.js LTS 22 o posterior y conexión a Internet. No requiere npm install, servicios de pago, una cuenta de Cloudflare ni descargar el resto de ODÍN. Ejecutar Node normalmente no necesita administrador. Instalarlo puede requerir autorización en equipos gestionados.

1. Descomprime TODO el ZIP en una carpeta.
2. Windows: abre Iniciar motor.cmd. macOS, Linux o terminal: entra en la carpeta y ejecuta:
   node motor/local-server.mjs
3. Deja esa ventana abierta y visita:
   http://127.0.0.1:4178/preview-certificates/?mode=local
4. En la pantalla del analizador pulsa Activar motor y consulta tus dominios.
5. Parar motor cancela las consultas y desactiva nuevos análisis. El servicio local queda escuchando para reactivarlo. Para cerrar TODO, pulsa Ctrl+C en la terminal o cierra la ventana.

El enlace abre la pantalla: no inicia un programa cerrado. No hay un servicio instalado al arrancar Windows ni permisos persistentes. No abras puertos ni compartas el servicio en tu red. Solo escucha en 127.0.0.1; valida Host/Origin y solo consulta dominios públicos HTTPS. Esta aplicación conecta directamente a cada dominio.

Los archivos motor/probe-core.mjs y motor/local-server.mjs contienen el código completo del motor y del servicio. Puedes abrirlos con un editor o leerlos desde la pestaña avanzada de la web de ODÍN. Los certificados públicos no contienen claves privadas. El motor lee también certificados inválidos para diagnosticar el error y lo indica en el informe. PQC necesita grupos compatibles en el OpenSSL integrado de Node (normalmente 3.5 o posterior); las capacidades se muestran en pantalla. Marca Probar grupos PQC para hasta tres conexiones TLS 1.3 adicionales por dominio. No instala ni ejecuta OpenSSL externo. No valida revocación en tiempo real ni garantiza la confianza futura de Chrome. Nada se guarda automáticamente.

Si node no se reconoce, instala Node y vuelve a abrir la terminal. Si el puerto 4178 está ocupado, utiliza el servicio que ya está abierto o cierra la copia anterior. Un cortafuegos corporativo puede requerir permiso para las conexiones salientes a las webs.
`;
const files=[{name:'motor/probe-core.mjs',content:engine},{name:'motor/pqc-probe.mjs',content:pqc},{name:'motor/local-server.mjs',content:server},{name:'Iniciar motor.cmd',content:launcher},{name:'LEEME.txt',content:readme}];
const onlineHTML=await readFile(resolve(dist,'preview-certificates/index.html'),'utf8');
const workspace=onlineHTML.split('<!-- analyzer:start -->')[1]?.split('<!-- analyzer:end -->')[0];
if(!workspace)throw Error('No se encuentra la pantalla del analizador.');
const localHTML=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Analizador local de certificados</title><link rel="stylesheet" href="/src/styles/global.css"><link rel="stylesheet" href="/preview-web-extractor/extractor.css"><link rel="stylesheet" href="/preview-certificates/certificates.css"></head><body class="tool-page" data-certificates-mode="local"><a class="skip-link" href="#contenido">Saltar al contenido</a><main id="contenido" class="wx-page"><header class="wx-heading"><p class="eyebrow">ANÁLISIS LOCAL</p><h1>Certificados web</h1><p>Consulta certificados directamente desde tu ordenador.</p><small>Sin historial · Hasta 10 dominios por consulta</small></header><section class="wx-panel"><h2 class="wx-section-title">Motor local</h2><p id="cert-runtime" class="wx-muted"></p><p id="cert-engine" role="status">Comprobando el servicio local…</p><div class="wx-entry-actions"><button id="cert-activate" type="button" disabled>Activar motor</button><button id="cert-deactivate" type="button" disabled>Parar motor</button></div><p class="wx-muted">Parar motor cancela las consultas y bloquea nuevos análisis. Para cerrar también el servicio, cierra su terminal o pulsa Ctrl+C.</p><label><input id="cert-pqc" type="checkbox" checked> Probar grupos PQC (hasta 3 conexiones TLS adicionales por dominio)</label><p class="wx-muted">El grupo predeterminado se informa por separado. Si el motor no admite un grupo o falla la red, no se declara que el servidor carezca de PQC.</p></section>${workspace.replace('La consulta online utiliza Domainee.','La conexión sale de tu ordenador, sin intermediarios.').replace('«Confiable según la fuente» indica que el proveedor confirma la confianza y la coincidencia del dominio.','«Confiable según la fuente» indica que el motor local ha validado la conexión y el nombre del dominio.').replace('La consulta online no facilita las curvas de las autoridades ni permite evaluar P‑256.','La raíz disponible puede proceder del almacén local del motor.')}</main><script type="module" src="/preview-certificates/certificates.js"></script></body></html>`;
await writeFile(resolve(folder,'local.html'),localHTML,'utf8');
files.push({name:'web/preview-certificates/local.html',content:localHTML});
const assets=['preview-certificates/certificates.js','preview-certificates/certificates-core.js','preview-certificates/certificates.css','preview-certificates/example-report.json','preview-web-extractor/extractor-core.js','preview-web-extractor/extractor.css','src/styles/global.css'];
for(const asset of assets)files.push({name:'web/'+asset,content:await readFile(resolve(dist,asset))});
for(const [name,content] of [['probe-core.mjs',engine],['pqc-probe.mjs',pqc],['local-server.mjs',server],['launcher.cmd',launcher]]){await writeFile(resolve(folder,'local-source',name+'.txt'),content,'utf8');}
const zip=createZip(files);await writeFile(resolve(folder,'motor-local-certificados.zip'),zip);await writeFile(resolve(folder,'motor-local-certificados.sha256'),createHash('sha256').update(zip).digest('hex')+'  motor-local-certificados.zip\n');
console.log('CERTIFICATES_PACKAGE='+files.length+' archivos · '+zip.length+' bytes');
