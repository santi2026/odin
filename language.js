const languages = {es: 'Español', ca: 'Català', en: 'English'};
const key = 'odin-language-v1';

function readLanguage() {
  try {
    const saved = window.localStorage.getItem(key);
    if (Object.hasOwn(languages, saved)) return saved;
  } catch { /* Use the default when browser storage is unavailable. */ }
  return 'es';
}

export const language = readLanguage();
export const locale = {es: 'es-ES', ca: 'ca-ES', en: 'en-GB'}[language];
export const say = (es, ca, en) => ({es, ca, en})[language] ?? es;
document.documentElement.lang = language;

export function languageControl() {
  const control = document.createElement('select');
  control.className = 'odin-language';
  control.setAttribute('aria-label', say('Idioma', 'Idioma', 'Language'));
  for (const [value, name] of Object.entries(languages)) {
    const option = new Option(value.toUpperCase(), value);
    option.label = value.toUpperCase();
    option.setAttribute('aria-label', name);
    option.lang = value;
    control.append(option);
  }
  control.value = language;
  control.addEventListener('change', () => {
    try { window.localStorage.setItem(key, control.value); } catch { control.value = language; return; }
    window.location.reload();
  });
  return control;
}
