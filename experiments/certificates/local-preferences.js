(() => {
  const transfer = /^#preferencias=(es|ca|en),(auto|dark|light)$/.exec(location.hash);
  if (!transfer) return;

  const [, language, mode] = transfer;
  document.documentElement.lang = language;
  try {
    localStorage.setItem('odin-language-v1', language);
    localStorage.setItem('odin-appearance-v1', JSON.stringify({mode}));
    history.replaceState(history.state, '', location.pathname + location.search);
  } catch { /* The browser may disable access to preferences. */ }
})();
