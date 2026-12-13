import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {parse} from 'parse5';
import {htmlCopy, jsCopy, verifyTranslations} from './localize.mjs';

const dictionaries = {
  ca: {'Desar canvis': 'Desa els canvis', 'Fitxer {0} carregat': 'S’ha carregat {0}', 'Local sense compte': 'Mode local', 'Escriu aquí': 'Escriu aquí'},
  en: {'Desar canvis': 'Save changes', 'Fitxer {0} carregat': 'Loaded {0}', 'Local sense compte': 'Local mode', 'Escriu aquí': 'Type here'},
};
for (const dictionary of Object.values(dictionaries)) {
  dictionary.success = 'translated style';
  dictionary['odin:refresh'] = 'translated event';
  dictionary['Primero {0}, segundo {1}'] = 'Second {1}, first {0}';
  dictionary['Mensaje principal: {0}'] = 'Main message: {0}';
}

const source = [
  "node.textContent = 'Desar canvis';",
  'fileNotice.textContent = `Fitxer ${file} carregat`;',
  'fileNotice.innerHTML = `<b>Fitxer ${escaped} carregat</b>`;',
  'storage.setItem("Desar canvis", file);',
  'setStatus(node, "Desar canvis", "success");',
  'announce("odin:refresh");',
  'notice.textContent = `Primero ${record(1)}, segundo ${record(2)}`;',
  'notice.innerHTML = `<b>Mensaje principal: ${`<em>Desar canvis</em>`}</b>`;',
].join('\n');
const compiled = jsCopy(source, null, 'test.js', dictionaries);
for (const [locale, action, result] of [['es', 'Desar canvis', 'Fitxer Desar canvis carregat'], ['ca', 'Desa els canvis', 'S’ha carregat Desar canvis'], ['en', 'Save changes', 'Loaded Desar canvis']]) {
  const writes = [], read = [], events = [], node = {}, notice = {}, fileNotice = {}, status = [];
  runInNewContext(compiled, {
    document: {documentElement: {lang: locale}}, node, notice, fileNotice, file: 'Desar canvis', escaped: '&lt;script&gt;',
    storage: {setItem: (...args) => writes.push(args)},
    setStatus: (_, ...args) => status.push(args),
    announce: event => events.push(event),
    record: value => (read.push(value), value),
  });
  assert.equal(node.textContent, action);
  assert.equal(fileNotice.textContent, result);
  assert.match(fileNotice.innerHTML, /&lt;script&gt;/);
  assert.equal(notice.textContent, locale === 'es' ? 'Primero 1, segundo 2' : 'Second 2, first 1');
  assert.equal(notice.innerHTML, `<b>${locale === 'es' ? 'Mensaje principal' : 'Main message'}: <em>${action}</em></b>`);
  assert.deepEqual(writes, [['Desar canvis', 'Desar canvis']]);
  assert.deepEqual(read, [1, 2]);
  assert.deepEqual(status, [[action, 'success']]);
  assert.deepEqual(events, ['odin:refresh']);
}

const html = htmlCopy('<!doctype html><html lang="es"><head><title>Desar canvis</title></head><body><select><option>Local sense compte</option></select><textarea aria-label="Escriu aquí">Desar canvis</textarea><code>Desar canvis</code></body></html>', dictionaries);
const document = parse(html);
const body = document.childNodes.find(node => node.tagName === 'html').childNodes.find(node => node.tagName === 'body');
const option = body.childNodes.find(node => node.tagName === 'select').childNodes[0];
assert.deepEqual(option.attrs, [{name: 'value', value: 'Local sense compte'}]);
assert.equal(body.childNodes.find(node => node.tagName === 'code').childNodes[0].value, 'Desar canvis');
const textarea = body.childNodes.find(node => node.tagName === 'textarea');
assert.equal(textarea.childNodes[0].value, 'Desar canvis');
assert.ok(textarea.attrs.some(attr => attr.name === 'data-odin-l10n'));
const alertModule = "import {submitMasterAlert} from './master-alert.js?v=4&profiles=2';\nsubmitMasterAlert({title:'Desar canvis'});";
const localizedAlert = jsCopy(alertModule, null, 'alert-sources.js', dictionaries, 'release');
assert.match(localizedAlert, /master-alert\.js\?v=4&profiles=2&idioma=release/);
assert.match(localizedAlert, /title:'Desar canvis'/);
assert.doesNotThrow(() => verifyTranslations(['Fitxer {0} carregat'][Symbol.iterator](), dictionaries));
assert.throws(() => verifyTranslations(['Fitxer {0} carregat'][Symbol.iterator](), {
  ca: dictionaries.ca, en: {},
}), /en · Fitxer \{0\} carregat/);
assert.throws(() => verifyTranslations(['Fitxer {0} carregat'], {
  ca: dictionaries.ca, en: {'Fitxer {0} carregat':'Loaded file'},
}), /en · Fitxer \{0\} carregat/);
console.log('LOCALIZATION_TESTS=PASS');
