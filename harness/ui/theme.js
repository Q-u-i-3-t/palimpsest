// Theme switcher. Applies a saved theme before first paint (called early in
// <head>) and exposes window.palimpsestTheme.set(name) for the Settings UI.
//
// Themes live in themes.css as [data-theme="..."] blocks on <html>. There is
// no light theme -- the app is dark-only. The default is "dracula".
(function () {
  var KEY = 'palimpsest-theme';
  var DEFAULT = 'dracula';
  var VALID = [
    'dracula', 'matte-black', 'vantablack', 'catppuccin',
    'tokyo-night', 'gruvbox', 'nord', 'everforest', 'kanagawa'
  ];

  function apply(name) {
    if (VALID.indexOf(name) === -1) name = DEFAULT;
    document.documentElement.setAttribute('data-theme', name);
  }

  var saved = DEFAULT;
  try {
    saved = localStorage.getItem(KEY) || DEFAULT;
  } catch (e) {}

  apply(saved);

  window.palimpsestTheme = {
    themes: VALID,
    get: function () {
      return document.documentElement.getAttribute('data-theme') || DEFAULT;
    },
    set: function (name) {
      if (VALID.indexOf(name) === -1) return;
      apply(name);
      try {
        localStorage.setItem(KEY, name);
      } catch (e) {}
    }
  };
})();