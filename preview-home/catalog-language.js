import {say} from '../language.js';

const translations = {
  'reloj-negro': ["Rellotges","Clocks","Tria un rellotge digital, analògic, de fitxes o en moviment.","Choose a digital, analogue, flip or moving clock."],
  'calendario': ["Calendari","Calendar","Consulta calendaris mensuals o anuals amb els festius.","Browse monthly or yearly calendars with holidays."],
  'cuenta-atras': ["Compte enrere","Countdown","Consulta el temps que falta per als teus esdeveniments.","Track the time remaining until your events."],
  'alarmas': ["Alarmes","Alarms","Programa avisos i recupera els que han vençut.","Schedule alerts and recover missed alarms."],
  'temporizador-cronometro': ["Temporitzador i cronòmetre","Timer and stopwatch","Programa un compte enrere o mesura el temps transcorregut.","Start a countdown or measure elapsed time."],
  'concentracion-pomodoro': ["Concentració · Pomodoro","Focus · Pomodoro","Alterna sessions de concentració i descans configurables.","Alternate custom focus and break sessions."],
  'calculadora-fechas': ["Calculadora de dates","Date calculator","Suma dies i calcula períodes entre dates.","Add days and calculate time between dates."],
  'conversor-universal': ["Conversor universal","Universal converter","Converteix les unitats més habituals.","Convert common units."],
  'relojes-del-mundo': ["Rellotges del món","World clocks","Compara ciutats amb les seves zones horàries.","Compare local times in different cities."],
  'fases-lunares': ["Fases lunars","Moon phases","Consulta la fase actual de la Lluna i els pròxims canvis.","See the Moon’s current phase and upcoming changes."],
  'mi-ip': ["La meva IP i xarxes","My IP and networks","Consulta IP, dominis i Whois, comprova IPv6 i calcula subxarxes CIDR.","Look up IP addresses, domains and Whois records, check IPv6 and calculate CIDR subnets."],
  'codigos-qr': ["Codis QR","QR codes","Crea un codi o llegeix-lo des d’una imatge o la càmera. Tot es processa al dispositiu.","Create a QR code or read one from an image or your camera. Processing stays on this device."],
  'html-a-texto': ["HTML a text","HTML to text","Extreu el text llegible d’un document HTML sense executar-lo.","Extract readable text from HTML without running it."],
  'codificador-texto-url': ["Codificador de text i URL","Text and URL encoder","Codifica, analitza URL i xifra text localment.","Encode and analyse URLs and encrypt text locally."],
  'generador-contrasenas': ["Generador de contrasenyes","Password generator","Crea contrasenyes, frases de pas i PIN aleatoris sense desar-ne l’historial.","Generate random passwords, passphrases and PINs without keeping a history."],
  'identificadores-control': ["Identificadors i dígits de control","Identifiers and check digits","Valida, calcula i genera exemples de NIF, NIE, CIF, IBAN i NUSS/NAF.","Validate and generate sample NIF, NIE, CIF, IBAN and NUSS/NAF numbers and calculate check digits."],
  'taller-de-texto': ["Taller de text","Text workshop","Transforma, ordena, substitueix, compta i extreu correus i URL.","Transform, sort, replace and count text, and extract emails and URLs."],
  'gastos-compartidos': ["Despeses compartides","Shared expenses","Reparteix factures entre persones o famílies i simplifica els pagaments.","Split bills between people or households and simplify payments."],
  'json-studio': ["Editor JSON, CSV i XML","JSON, CSV and XML editor","Obre, edita i transforma JSON, CSV i XML amb vistes de codi, taula i arbre.","Open, edit and transform JSON, CSV and XML in code, table and tree views."],
  'calculadora': ["Calculadora","Calculator","Calcula, corregeix i recupera operacions amb memòria, historial i finestra flotant.","Calculate, correct and recall expressions with memory, history and a floating window."],
  'zodiacos-tradiciones': ["Zodíacs i tradicions","Zodiacs and traditions","Consulta els dos zodíacs, la fase lunar i les tradicions d’una data.","Explore both zodiacs, the Moon phase and traditions associated with a date."],
  'autenticador-totp': ["Autenticador TOTP","TOTP authenticator","Genera codis de sis dígits amb la clau de configuració, sense desar-la ni crear comptes.","Generate six-digit codes from your setup key without storing it or creating an account."],
  'extractor-web': ["Extractor web","Web extractor","Extreu imatges, enllaços, correus, metadades, text i taules d’una pàgina HTML.","Extract images, links, emails, metadata, text and tables from an HTML page."],
  'certificados-web': ["Certificats web","Web certificates","Consulta certificats, compara altres motors i comprova l’intercanvi postquàntic amb l’analitzador local.","Inspect certificates, compare external checkers and test post-quantum key exchange with the local analyser."],
};

export function catalogCopy(tool) {
  const [ca, en, descriptionCa, descriptionEn] = translations[tool.slug] ?? [];
  return {
    name: say(tool.name, ca, en),
    description: say(tool.description, descriptionCa, descriptionEn),
  };
}

export function categoryLabel(category) {
  switch (category) {
    case 'Tiempo': return say(category, 'Temps', 'Time');
    case 'Cálculo': return say(category, 'Càlcul', 'Calculation');
    case 'Texto y datos': return say(category, 'Text i dades', 'Text and data');
    default: return category;
  }
}

export function translateCatalogShell() {
  const labels = [
    ['.skip-link', 'Saltar al contingut', 'Skip to content'],
    ['.catalog-intro .eyebrow', 'El teu espai d’utilitats', 'Your space for tools'],
    ['.catalog-intro p:not(.eyebrow)', 'Consulta, mesura i organitza el dia a dia amb eines senzilles que s’adapten a tu.', 'Look things up, measure and organise your day with simple tools that adapt to you.'],
    ['.intro-stat span', 'utilitats al catàleg', 'tools in the catalogue'],
    ['.section-heading .eyebrow', 'Catàleg', 'Catalogue'],
    ['.section-heading h2', 'Totes les eines', 'All tools'],
    ['.search-box .sr-only', 'Cerca eines', 'Search tools'],
    ['#open-tool-order', 'Ordena les eines', 'Arrange tools'],
    ['#empty-state', 'Cap eina coincideix amb la cerca.', 'No tools match your search.'],
    ['#tool-order-dialog header span', 'Personalitza', 'Customise'],
    ['#tool-order-dialog h2', 'Ordre de les eines', 'Tool order'],
    ['#tool-order-dialog header p', 'Arrossega cada eina o utilitza els botons per col·locar-la.', 'Drag each tool or use the buttons to position it.'],
    ['#reset-tool-order', 'Restableix l’ordre d’ODÍN', 'Restore the ODÍN order'],
    ['#tool-order-dialog button[value=default]', 'Desa i tanca', 'Save and close'],
    ['.site-footer span:first-child', 'ODÍN · eines clares per a cada dia', 'ODÍN · simple tools for every day'],
    ['.site-footer span:last-child', 'Privadesa primer · sense publicitat', 'Privacy first · no ads'],
  ];
  for (const [selector, ca, en] of labels) {
    const node = document.querySelector(selector);
    node.textContent = say(node.textContent, ca, en);
  }
  const intro = document.querySelector('.catalog-intro h1');
  intro.innerHTML = say(intro.innerHTML, 'Troba. Utilitza. <em>Aprèn.</em>', 'Find. Use. <em>Learn.</em>');
  document.title = say(document.title, 'ODÍN · eines útils', 'ODÍN · useful tools');
  const input = document.querySelector('#tool-search');
  input.placeholder = say(input.placeholder, 'Cerca per nom o funció', 'Search by name or purpose');
  document.querySelector('#catalog-filters').setAttribute('aria-label', say('Filtrar por categoría', 'Filtra per categoria', 'Filter by category'));
  document.querySelector('#tool-order-dialog button[value=cancel]').setAttribute('aria-label', say('Cerrar', 'Tanca', 'Close'));
}
