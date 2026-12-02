import assert from 'node:assert/strict';
import {webURL,inputURL,uniqueRows,csv,readLimited} from '../preview-web-extractor/extractor-core.js';
assert.equal(webURL('javascript:alert(1)'),'');assert.equal(webURL('https://user:pass@example.com'),'');assert.equal(webURL('/rutas','https://example.com/base'),'https://example.com/rutas');assert.equal(webURL('/rutas'),'');assert.equal(inputURL('example.com'),'https://example.com/');assert.throws(()=>inputURL('javascript:alert(1)'));
assert.equal(uniqueRows([{url:'a'},{url:'a'},{url:'b'}]).length,2);assert.ok(csv([['=HYPERLINK("bad")','a,b']]).includes("'=HYPERLINK"));assert.ok(csv([['a"b']]).includes('a""b'));
const response=new Response(new Uint8Array([1,2,3]));assert.deepEqual([...await readLimited(response,3)],[1,2,3]);await assert.rejects(readLimited(new Response(new Uint8Array(4)),3),/límite/);await assert.rejects(readLimited(new Response('x',{headers:{'content-length':'100'}}),3),/límite/);
console.log('Extractor web: URL seguras, CSV, duplicados y límites de descarga correctos.');
