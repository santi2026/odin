import assert from 'node:assert/strict';
import {certificateHost,normalizeDomainee} from '../preview-certificates/certificates-core.js';
assert.equal(certificateHost('www.google.es'),'www.google.es');assert.equal(certificateHost('https://www.google.es/ruta'),'www.google.es');
for(const host of ['https://127.0.0.1/','https://2130706433/','https://[::1]/','https://foo.local/','https://user:pass@google.com/','https://google.com:8080/'])assert.throws(()=>certificateHost(host));
const payload={ok:true,data:{host:'example.com',authorized:true,validTo:'2027-01-02T00:00:00Z',validFrom:'2026-10-02T00:00:00Z',pubkeyBits:256,altNames:['*.example.com','example.com'],chain:[{subject:{CN:'example.com'},issuer:{CN:'Authority'},fingerprint256:'AA:BB',serialNumber:'123',validTo:'2027-01-02T00:00:00Z'}]}};
let report=normalizeDomainee(payload,'example.com',Date.parse('2027-01-01T00:00:00Z'));assert.equal(report.daysRemaining,1);assert.equal(report.trustedByProvider,true);assert.equal(report.trustedByNode,null);assert.equal(report.hostnameMatches,true);assert.equal(report.chromeP256,'not-checked');assert.equal(report.certificates[0].p256,null);assert.equal(report.certificates[0].keyType,null);assert.equal(report.certificates[0].curve,null);assert.equal(report.certificates[0].fingerprint256,'AA:BB');assert.equal(report.chainComplete,null);
assert.throws(()=>normalizeDomainee(payload,'other.com'));assert.throws(()=>normalizeDomainee({ok:false},'example.com'));
report=normalizeDomainee({...payload,data:{...payload.data,altNames:['*.example.com'],host:'deep.sub.example.com'}},'deep.sub.example.com');assert.equal(report.hostnameMatches,false);
console.log('Consulta online: dominios, fechas, coincidencia, procedencia y P-256 no inferido correctos.');
