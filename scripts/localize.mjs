import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join, relative} from 'node:path';
import {parseFragment} from 'parse5';
import ts from 'typescript';

const translatedAttributes = new Set(['alt', 'aria-label', 'aria-description', 'placeholder', 'title', 'data-label']);
const rawText = new Set(['script', 'style', 'code', 'pre', 'kbd', 'svg', 'textarea']);
const displayProperty = /^(textContent|innerText|innerHTML|title|placeholder|ariaLabel)$/;
const displayCall = /^(alert|confirm|prompt|button|.*(?:Status|Feedback|Message|Toast|Notice|NoticeText|Error|Announce|Progress|Validation))$/i;
const displayValues = /^(messages|statusLabels|statusText|displayValue|emptyMessage|modeLabel|formatError|TC_FLOAT_MODULES)$/i;
const uiLists = /^(WESTERN|ANIMALS|STEMS|MONTH_TRADITIONS|ASTRONOMICAL)$/;
const internalToken = /^(?:success|error|info|warning|warn|notice|loading|pending|active|inactive|local|remote|none|null|default|odin[:.-][\w-]+)$/i;
const labelProperty = /^(label|title|caption|description|hint|help|tooltip|shortLabel|emptyMessage|statusText)$/;
const labelFunction = /(?:label|description|caption|readable|display|statusText|explain|hint|repeatText|formatError)$/i;
const marker = /ZZODINPH(\d+)ZZ/g;
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function isCopy(text) {
  const plain = text.replace(marker, '').replace(/&[#a-z0-9]+;/gi, '').trim();
  return /\p{L}{2,}/u.test(plain) && !/^(?:[\w.+-]+:\/\/|[/.]|--[a-z]|0x[\da-f])/i.test(plain) &&
    !/^[A-Z\d._/-]{2,}$/.test(plain) && !/^[\w-]+\.(?:js|json|html|csv|css|zip|webp|png)$/i.test(plain);
}

const viewArguments = {
  'codec.js': {flash:1},
  'converter-core.js': {factorUnit:1},
  'extractor.js': {node:1, table:0, selectFilter:0},
  'network.js': {node:1, facts:1, finish:2},
  'qr.js': {clearPreview:0, flash:0},
  'text-workshop.js': {setOutput:[1,2]},
  'zodiac.js': {showWarning:0, setText:1},
};
const viewCollections = {
  'converter.js': ['notes'],
  'identifier-core.js': ['CIF_TYPES'],
  'extractor.js': ['resultLabels'],
  'network.js': ['rdapEventLabels','scopeLabels'],
  'text-workshop.js': ['items'],
};

function htmlSpans(markup) {
  const spans = [];
  function visit(node) {
    if (node.attrs?.some(attr => attr.name === 'translate' && attr.value === 'no')) return;
    const loc = node.sourceCodeLocation;
    if (node.nodeName === '#text' && loc && isCopy(node.value)) {
      const raw = markup.slice(loc.startOffset, loc.endOffset);
      const owner = node.parentNode;
      const optionStart = owner?.tagName === 'option' && !owner.attrs.some(attr => attr.name === 'value')
        ? owner.sourceCodeLocation.startTag.startOffset + '<option'.length : undefined;
      spans.push({start: loc.startOffset, end: loc.endOffset, value: node.value, original: raw, tag: owner?.tagName, optionStart});
    }
    for (const attr of node.attrs ?? []) {
      const actionLabel = node.tagName === 'input' && attr.name === 'value' &&
        node.attrs.some(item => item.name === 'type' && /^(button|submit|reset)$/.test(item.value));
      const description = node.tagName === 'meta' && attr.name === 'content' &&
        node.attrs.some(item => item.name === 'name' && item.value === 'description');
      if (!translatedAttributes.has(attr.name) && !actionLabel && !description) continue;
      const position = loc?.attrs?.[attr.name];
      if (!position || !isCopy(attr.value)) continue;
      const raw = markup.slice(position.startOffset, position.endOffset);
      const quotes = raw.match(/=\s*(["'])([\s\S]*)\1$/);
      if (!quotes) continue;
      const start = position.endOffset - quotes[2].length - 1;
      spans.push({start, end: position.endOffset - 1, value: attr.value, original: quotes[2], attribute: attr.name, tagStart: loc.startTag.startOffset + node.tagName.length + 1});
    }
    if (!rawText.has(node.tagName)) for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parseFragment(markup, {sourceCodeLocationInfo: true}));
  return spans.sort((a, b) => a.start - b.start);
}

function message(value) {
  const expressions = [];
  const text = value.trim().replace(marker, (_, index) => {
    expressions.push(Number(index));
    return '{' + (expressions.length - 1) + '}';
  });
  return {text, expressions};
}

function renderMessage(original, loc, kind) {
  const {text, expressions} = message(original);
  const copy = loc(text);
  if (!copy) return null;
  const left = original.match(/^\s*/)[0], right = original.match(/\s*$/)[0];
  if (!expressions.length) {
    const result = left + copy + right;
    return kind === 'html' ? escapeHtml(result) : JSON.stringify(result);
  }
  return {text: copy, expressions, left, right};
}

const lookup = (dictionary, key) => Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;

function replaceSpans(input, edits) {
  let value = '', cursor = 0;
  for (const {start, end, value: replacement} of edits) {
    value += input.slice(cursor, start) + replacement;
    cursor = end;
  }
  return value + input.slice(cursor);
}

function templateParts(node, source, edits = []) {
  if (!ts.isTemplateExpression(node)) return {content: node.text, expressions: []};
  const expressions = [];
  let content = node.head.text;
  for (const span of node.templateSpans) {
    content += 'ZZODINPH' + expressions.length + 'ZZ' + span.literal.text;
    const start = span.expression.getStart(source);
    const nested = edits.filter(edit => edit.start >= start && edit.end <= span.expression.end)
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const applicable = [];
    for (const edit of nested) {
      if (!applicable.length || edit.start - start >= applicable.at(-1).end) {
        applicable.push({...edit, start: edit.start - start, end: edit.end - start});
      }
    }
    expressions.push(replaceSpans(span.expression.getText(source), applicable));
  }
  return {content, expressions};
}

function templateString(content, expressions) {
  const emit = text => text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  let start = 0, output = '`';
  for (const match of content.matchAll(marker)) {
    output += emit(content.slice(start, match.index)) + '${' + expressions[Number(match[1])] + '}';
    start = match.index + match[0].length;
  }
  return output + emit(content.slice(start)) + '`';
}

function localizedParts(parts, loc, kind) {
  const spans = kind === 'html' ? htmlSpans(parts.content) : [{start: 0, end: parts.content.length, value: parts.content}];
  const edits = [];
  for (const span of spans) {
    if (!isCopy(span.value)) continue;
    if (span.optionStart !== undefined) continue;
    const copy = renderMessage(span.value, loc, kind);
    if (copy === null) continue;
    if (typeof copy === 'string') {
      edits.push({start: span.start, end: span.end, value: kind === 'html' ? copy : JSON.parse(copy)});
    } else {
      const translated = (kind === 'html' ? escapeHtml(copy.text) : copy.text)
        .replace(/\{(\d+)\}/g, (_, i) => 'ZZODINPH' + copy.expressions[Number(i)] + 'ZZ');
      edits.push({start: span.start, end: span.end, value: copy.left + translated + copy.right});
    }
  }
  return edits.length ? replaceSpans(parts.content, edits) : null;
}

function versionAsset(path, version) {
  if (!version || !/^(?:\/[^/]|\.{1,2}\/)/.test(path) || !/\.(?:js|css)(?:\?|$)/.test(path)) return path;
  return path + (path.includes('?') ? '&' : '?') + 'idioma=' + version;
}

export function jsCopy(js, loc, file, dictionaries, version) {
  const source = ts.createSourceFile(file, js, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const filename = file.split(/[\\/]/).at(-1);
  const edits = [];
  function candidate(node, kind) {
    if (!node) return;
    if (ts.isParenthesizedExpression(node)) return candidate(node.expression, kind);
    if (ts.isConditionalExpression(node)) {
      candidate(node.whenTrue, kind);
      candidate(node.whenFalse, kind);
      return;
    }
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.PlusToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) {
      candidate(node.left, kind);
      candidate(node.right, kind);
      return;
    }
    if (!ts.isStringLiteralLike(node) && !ts.isTemplateExpression(node)) return;
    const parts = templateParts(node, source, edits);
    if (/^\s*<[a-z][\s\S]*>/i.test(parts.content)) kind = 'html';
    if (!dictionaries) { localizedParts(parts, loc, kind); return; }
    let value = parts.expressions.length ? templateString(parts.content, parts.expressions) : node.getText(source);
    let translated = false;
    for (const [locale, dictionary] of Object.entries(dictionaries)) {
      const copy = localizedParts(parts, key => lookup(dictionary, key), kind);
      if (copy === null || copy === parts.content) continue;
      const literal = parts.expressions.length
        ? '((...values) => ' + templateString(copy, parts.expressions.map((_, i) => 'values[' + i + ']')) + ')(' +
          parts.expressions.map(expression => '(' + expression + ')').join(', ') + ')'
        : JSON.stringify(copy);
      value = 'globalThis.document?.documentElement.lang === ' + JSON.stringify(locale) + ' ? ' + literal + ' : ' + value;
      translated = true;
    }
    if (translated) edits.push({start: node.getStart(source), end: node.end, value: '(' + value + ')'});
  }
  function displayValuesIn(node) {
    if (!node) return;
    if (ts.isParenthesizedExpression(node) || ts.isSpreadElement(node)) {
      displayValuesIn(node.expression);
    } else if (ts.isConditionalExpression(node)) {
      displayValuesIn(node.whenTrue);
      displayValuesIn(node.whenFalse);
    } else if (ts.isArrayLiteralExpression(node)) {
      for (const entry of node.elements) displayValuesIn(entry);
    } else if (ts.isObjectLiteralExpression(node)) {
      for (const property of node.properties) if (ts.isPropertyAssignment(property)) displayValuesIn(property.initializer);
    } else {
      candidate(node, 'text');
    }
  }
  function visit(node) {
    ts.forEachChild(node, visit);
    if (version && (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const path = node.moduleSpecifier;
      const next = versionAsset(path.text, version);
      if (next !== path.text) edits.push({start: path.getStart(source), end: path.end, value: JSON.stringify(next)});
    }
    // The alert engine stores canonical titles. Localize them when displaying the notice.
    if (file === 'alert-sources.js') return;
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isPropertyAccessExpression(node.left) && displayProperty.test(node.left.name.text)) {
      candidate(node.right, node.left.name.text === 'innerHTML' ? 'html' : 'text');
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const name = ts.isIdentifier(node.expression) ? node.expression.text :
        ts.isPropertyAccessExpression(node.expression) ? node.expression.name.text : '';
      const args = node.arguments ?? [];
      const positions = viewArguments[filename]?.[name];
      if (positions !== undefined) for (const index of [].concat(positions)) displayValuesIn(args[index]);
      if (file.endsWith('certificates.js') && name === 'el') candidate(args[1], 'text');
      if (file.endsWith('certificates.js') && name === 'certificateCopy') displayValuesIn(args[0]);
      if (dictionaries && name === 'DateTimeFormat' && args[0] && ts.isStringLiteralLike(args[0]) &&
          args[0].text === 'es-ES') {
        edits.push({start: args[0].getStart(source), end: args[0].end,
          value: '({ca:"ca-ES",en:"en-GB"}[globalThis.document?.documentElement.lang] ?? "es-ES")'});
      }
      if (name === 'setAttribute' && args[0] && ts.isStringLiteralLike(args[0]) && translatedAttributes.has(args[0].text)) candidate(args[1], 'text');
      if (/^(alert|confirm|prompt|button|Error)$/.test(name)) {
        candidate(args[0], 'text');
      } else if (file.endsWith('time-center.js') && name === 'card') {
        for (const arg of args.slice(0, 3)) candidate(arg, 'text');
      } else if (displayCall.test(name)) {
        for (const arg of args) {
          if (ts.isStringLiteralLike(arg) && internalToken.test(arg.text)) continue;
          candidate(arg, 'text');
        }
      }
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && displayValues.test(node.name.text)) {
      displayValuesIn(node.initializer);
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      if (viewCollections[filename]?.includes(node.name.text)) displayValuesIn(node.initializer);
      if (filename==='extractor.js' && node.name.text==='tabs' && node.initializer && ts.isArrayLiteralExpression(node.initializer)) {
        for (const entry of node.initializer.elements) if (ts.isArrayLiteralExpression(entry)) candidate(entry.elements[1], 'text');
      }
      if (/zodiac-core\.js$/.test(file) && uiLists.test(node.name.text)) displayValuesIn(node.initializer);
      if (/(?:moon|zodiac-core|time-center)\.js$/.test(file) && node.name.text === 'names') displayValuesIn(node.initializer);
      if (/(?:theme|theme-bootstrap)\.js$/.test(file) && node.name.text === 'labels') displayValuesIn(node.initializer);
      if (file.endsWith('time-center.js') && node.name.text === 'phase' && node.initializer && ts.isConditionalExpression(node.initializer)) candidate(node.initializer, 'text');
    }
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) &&
        labelProperty.test(node.name.text)) {
      candidate(node.initializer, 'text');
    }
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
      if (filename==='codec-core.js' && node.name.text==='note') candidate(node.initializer, 'text');
      if ((filename==='identifier-core.js' && node.name.text==='parts') ||
          (filename==='identifiers.js' && node.name.text==='types')) displayValuesIn(node.initializer);
      if (filename==='world.js' && ['name','country','continent'].includes(node.name.text)) candidate(node.initializer, 'text');
    }
    if (ts.isReturnStatement(node)) {
      let owner = node.parent;
      while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
      if (owner?.name && ts.isIdentifier(owner.name) && (displayValues.test(owner.name.text) || labelFunction.test(owner.name.text))) displayValuesIn(node.expression);
      if (filename==='qr-reader.js' && owner?.name?.text==='classifyContent') displayValuesIn(node.expression);
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
      const {content} = templateParts(node, source);
      if (/^\s*<[a-z][\s\S]*>/i.test(content)) candidate(node, 'html');
    }
  }
  visit(source);
  const ordered = edits.sort((a, b) => a.start - b.start || b.end - a.end);
  const unique = [];
  for (const edit of ordered) if (!unique.length || edit.start >= unique.at(-1).end) unique.push(edit);
  return replaceSpans(js, unique);
}

export async function collectMessages(source, files) {
  const messages = new Map();
  for (const file of files) {
    const value = await readFile(join(source, file), 'utf8');
    const add = text => { if (!messages.has(text)) messages.set(text, []); const pages = messages.get(text); if (!pages.includes(file)) pages.push(file); };
    if (file.endsWith('.html')) for (const span of htmlSpans(value)) add(span.value.trim());
    else jsCopy(value, text => { add(text); return null; }, file);
  }
  const {tools} = JSON.parse(await readFile(join(source, 'catalog-data.json'), 'utf8'));
  for (const tool of tools) for (const {value} of htmlSpans(tool.preview)) {
    const text = value.trim();
    const pages = messages.get(text) ?? [];
    if (!pages.includes('catalog-data.json')) pages.push('catalog-data.json');
    messages.set(text, pages);
  }
  return messages;
}

export function htmlMessageKeys(html) {
  return htmlSpans(html).map(span => span.value.trim());
}

export function verifyTranslations(keys, dictionaries) {
  const problems = [];
  const required = new Set(keys);
  const placeholders = text => [...text.matchAll(/\{\d+\}/g)].map(match => match[0]).sort().join();
  for (const locale of ['ca', 'en']) {
    const dictionary = dictionaries[locale] ?? {};
    for (const [key, value] of Object.entries(dictionary)) {
      if (typeof value !== 'string' || !value.trim() || placeholders(key) !== placeholders(value)) {
        problems.push(locale + ' · ' + key);
      }
    }
    for (const key of required) {
      if (!Object.hasOwn(dictionary, key)) problems.push(locale + ' · ' + key);
    }
  }
  if (problems.length) {
    throw new Error('Traducciones incompletas o con variables incorrectas (' + problems.length + '):\n' + problems.join('\n'));
  }
}

const shared = [
  'account-client.js', 'account-ui.js', 'account-sync-ui.js', 'account-sync.js', 'profile-bootstrap.js',
  'theme.js', 'global-timer.js', 'alert-sources.js', 'time-center.js', 'master-alert.js', 'master-alert-core.js',
];

const startLanguage = `<script>(()=>{try{const lang=localStorage.getItem('odin-language-v1');if(lang==='ca'||lang==='en')document.documentElement.lang=lang;}catch{}})();</script>`;
const scriptData = value => JSON.stringify(value).replace(/</g, '\\u003c');

export function htmlCopy(html, dictionaries, version) {
  const entries = [], edits = [], tags = new Map(), titles = {};
  for (const span of htmlSpans(html)) {
    const key = span.value.trim();
    const copy = Object.fromEntries(Object.entries(dictionaries)
      .filter(([, dictionary]) => lookup(dictionary, key) && dictionary[key] !== key)
      .map(([locale, dictionary]) => [locale, dictionary[key]]));
    if (!Object.keys(copy).length) continue;
    if (span.tag === 'title' && !span.attribute) { Object.assign(titles, copy); continue; }
    const id = entries.length;
    entries.push([span.attribute ?? null, copy]);
    if (span.attribute) {
      const ids = tags.get(span.tagStart) ?? [];
      ids.push(id);
      tags.set(span.tagStart, ids);
    } else {
      edits.push({start: span.start, end: span.start, value: '<!--odin-l10n:' + id + '-->'});
      if (span.optionStart !== undefined) edits.push({
        start: span.optionStart, end: span.optionStart, value: ' value="' + escapeHtml(key.replace(/\s+/g, ' ')) + '"',
      });
    }
  }
  for (const [position, ids] of tags) edits.push({
    start: position, end: position, value: ' data-odin-l10n="' + ids.join(',') + '"',
  });
  if (!entries.length && !Object.keys(titles).length) return html;
  const runtime = `<script>(() => {
    const lang = document.documentElement.lang;
    if (lang !== 'ca' && lang !== 'en') return;
    const entries = ${scriptData(entries)}, titles = ${scriptData(titles)};
    if (titles[lang]) document.title = titles[lang];
    for (const node of document.querySelectorAll('[data-odin-l10n]')) {
      for (const id of node.dataset.odinL10n.split(',')) {
        const [name, values] = entries[id];
        if (values[lang]) node.setAttribute(name, values[lang]);
      }
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
    while (walker.nextNode()) {
      const comment = walker.currentNode;
      if (!comment.data.startsWith('odin-l10n:') || comment.nextSibling?.nodeType !== Node.TEXT_NODE) continue;
      const value = entries[Number(comment.data.slice('odin-l10n:'.length))]?.[1][lang];
      if (value) comment.nextSibling.data = comment.nextSibling.data.replace(/\\S(?:[\\s\\S]*\\S)?/, () => value);
    }
  })();</script>`;
  const result = replaceSpans(html, edits.sort((a, b) => a.start - b.start))
    .replace(/<head\b[^>]*>/i, tag => tag + startLanguage)
    .replace(/<\/body>/i, tag => runtime + tag);
  return result.replace(/(<(?:script|link)\b[^>]*\b(?:src|href)=["'])([^"']+)/gi,
    (_, lead, path) => lead + versionAsset(path, version));
}

export async function localizeSite(root, output) {
  const dictionaryText = await readFile(join(root, 'translations.json'), 'utf8');
  const dictionaries = JSON.parse(dictionaryText);
  const files = await languageFiles(root);
  verifyTranslations((await collectMessages(root, files)).keys(), dictionaries);
  const assets = await Promise.all(files.map(async file => [file, await readFile(join(output, file), 'utf8')]));
  const hash = createHash('sha256').update(dictionaryText)
    .update(await readFile(new URL('./localize.mjs', import.meta.url)));
  for (const [file, existing] of assets) hash.update(file).update(existing);
  const version = hash.digest('hex').slice(0, 12);
  for (const [file, existing] of assets) {
    const target = join(output, file);
    const localized = file.endsWith('.html') ? htmlCopy(existing, dictionaries, version) : jsCopy(existing, null, file, dictionaries, version);
    if (existing === localized) continue;
    if (file.endsWith('.js') && ts.createSourceFile(file, localized, ts.ScriptTarget.Latest).parseDiagnostics.length) {
      throw new Error('JavaScript localizado no válido: ' + relative(output, target));
    }
    await writeFile(target, localized);
  }
  const catalogPath = join(output, 'catalog-data.json');
  const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
  for (const tool of catalog.tools) {
    tool.previewLocales = Object.fromEntries(Object.entries(dictionaries).map(([locale, dictionary]) => [
      locale, localizedParts({content: tool.preview, expressions: []}, key => lookup(dictionary, key), 'html') ?? tool.preview,
    ]));
  }
  await writeFile(catalogPath, JSON.stringify(catalog));
  await writeFile(join(output, 'index.html'), await readFile(join(output, 'preview-home/index.html')));
}

export async function languageFiles(source) {
  const files = [...shared];
  for (const folder of await readdir(source, {withFileTypes: true})) {
    if (!folder.isDirectory() || !/^preview(?:-|$)/.test(folder.name)) continue;
    for (const file of await readdir(join(source, folder.name), {withFileTypes: true})) {
      if (file.isFile() && /\.(?:js|html)$/.test(file.name) && !/^(?:qrcode|jsQR-reader|catalog-language)\.js$/.test(file.name)) {
        files.push(join(folder.name, file.name));
      }
    }
  }
  return files;
}
