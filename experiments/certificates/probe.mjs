import {inspectList} from './probe-core.mjs';
const hosts=process.argv.slice(2);if(!hosts.length){console.error('Uso: node experiments/certificates/probe.mjs dominio [dominio…]');process.exitCode=1;}
else{try{console.log(JSON.stringify(await inspectList(hosts),null,2));}catch(error){console.error(error.message);process.exitCode=1;}}
