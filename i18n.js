(function () {
  const STORAGE_KEY = 'max-portfolio-lang';
  const DEFAULT_LANG = 'en';
  const SUPPORTED_LOCALES = ['en', 'zh-Hant'];

  const localeCache = {};
  let currentMessages = null;

  // Resolve locales next to this script rather than the page URL, so the 404 page
  // (served at arbitrary nested paths on GitHub Pages) still finds them.
  const SCRIPT_URL = (document.currentScript && document.currentScript.src) || window.location.href;

  function getStoredLang() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored && SUPPORTED_LOCALES.includes(stored)) {
        return stored;
      }
    } catch (e) {
      // ignore
    }
    return detectBrowserLang();
  }

  function detectBrowserLang() {
    const browserLang = (
      (navigator.languages && navigator.languages[0]) ||
      navigator.language ||
      navigator.userLanguage ||
      ''
    ).toLowerCase();
    return browserLang.startsWith('zh') ? 'zh-Hant' : DEFAULT_LANG;
  }

  function storeLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {
      // ignore
    }
  }

  function getNested(obj, key) {
    if (!obj || !key) return undefined;
    const parts = key.split('.');
    let current = obj;
    for (let i = 0; i < parts.length; i++) {
      if (current && Object.prototype.hasOwnProperty.call(current, parts[i])) {
        current = current[parts[i]];
      } else {
        return undefined;
      }
    }
    return current;
  }

  // English lives in the HTML itself. Remember it before translating so that switching
  // back restores the exact markup (icons, <strong> labels) instead of plain text from en.json.
  const originalHTML = new Map();
  const originalAttrs = new Map();
  let originalMetaDesc = null;
  let originalsSaved = false;

  function parseAttrSpec(el) {
    // Supports multiple attributes: aria-label:nav.home,title:nav.home
    const attrSpec = el.getAttribute('data-i18n-attr') || '';
    return attrSpec.split(',').map(function (p) { return p.trim(); }).filter(Boolean).map(function (pair) {
      return pair.split(':').map(function (p) { return p.trim(); });
    }).filter(function (pair) { return pair[0] && pair[1]; });
  }

  function saveOriginals() {
    if (originalsSaved) return;
    originalsSaved = true;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      originalHTML.set(el, el.innerHTML);
    });
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      const attrs = {};
      parseAttrSpec(el).forEach(function (pair) {
        attrs[pair[0]] = el.getAttribute(pair[0]);
      });
      originalAttrs.set(el, attrs);
    });
    const metaDesc = document.querySelector('meta[name="description"]');
    originalMetaDesc = metaDesc ? metaDesc.getAttribute('content') : null;
  }

  function restoreOriginals() {
    currentMessages = null;
    document.documentElement.lang = DEFAULT_LANG;
    originalHTML.forEach(function (html, el) {
      el.innerHTML = html;
    });
    originalAttrs.forEach(function (attrs, el) {
      Object.keys(attrs).forEach(function (attr) {
        if (attrs[attr] === null) {
          el.removeAttribute(attr);
        } else {
          el.setAttribute(attr, attrs[attr]);
        }
      });
    });
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && originalMetaDesc !== null) {
      metaDesc.setAttribute('content', originalMetaDesc);
    }
    finishLanguageChange(DEFAULT_LANG);
  }

  function finishLanguageChange(lang) {
    updateLangSwitcherUI(lang);
    updateDownloadLinks(lang);
    document.documentElement.classList.remove('i18n-pending');
  }

  function applyTranslations(lang, messages) {
    if (!messages) return;
    currentMessages = messages;

    document.documentElement.lang = lang;

    // Meta: description only (title is set via data-i18n on the title element)
    if (typeof messages.metaDescription === 'string') {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute('content', messages.metaDescription);
      }
    }

    // Text content (includes title via data-i18n on <title>)
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      const val = getNested(messages, key);
      if (typeof val === 'string') {
        el.textContent = val;
      }
    });

    // Expand/collapse button state (experience page)
    document.querySelectorAll('.experience-card').forEach(function (card) {
      const btn = card.querySelector('.expand-details-btn');
      if (!btn) return;
      const span = btn.querySelector('span[data-i18n]');
      if (!span) return;
      const key = card.classList.contains('expanded') ? 'aria.collapseDetails' : 'aria.expandDetails';
      const val = getNested(messages, key);
      if (typeof val === 'string') {
        span.textContent = val;
      }
    });

    // Attributes
    document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      parseAttrSpec(el).forEach(function (pair) {
        const val = getNested(messages, pair[1]);
        if (typeof val === 'string') {
          el.setAttribute(pair[0], val);
        }
      });
    });

    finishLanguageChange(lang);
  }

  var DRIVE_DOWNLOAD_BASE = 'https://drive.google.com/uc?export=download&id=';

  function updateDownloadLinks(lang) {
    var resumeLink = document.querySelector('a[data-download-resume]');
    var cvLink = document.querySelector('a[data-download-cv]');
    if (resumeLink) {
      var id = (lang === 'zh-Hant' ? (resumeLink.getAttribute('data-id-zh') || resumeLink.getAttribute('data-id-en')) : resumeLink.getAttribute('data-id-en')) || '';
      resumeLink.href = id ? DRIVE_DOWNLOAD_BASE + id : resumeLink.href;
    }
    if (cvLink) {
      var idCV = (lang === 'zh-Hant' ? (cvLink.getAttribute('data-id-zh') || cvLink.getAttribute('data-id-en')) : cvLink.getAttribute('data-id-en')) || '';
      cvLink.href = idCV ? DRIVE_DOWNLOAD_BASE + idCV : cvLink.href;
    }
  }

  function updateLangSwitcherUI(activeLang) {
    const buttons = document.querySelectorAll('.lang-switcher .lang-btn');
    buttons.forEach(function (btn) {
      const lang = btn.getAttribute('data-lang');
      const isActive = lang === activeLang;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  function loadLocale(lang) {
    if (localeCache[lang]) {
      return Promise.resolve(localeCache[lang]);
    }
    const url = new URL('locales/' + lang + '.json', SCRIPT_URL).href;
    return fetch(url, { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Failed to load locale: ' + lang);
        }
        return res.json();
      })
      .then(function (json) {
        localeCache[lang] = json;
        return json;
      });
  }

  function setLanguage(lang) {
    if (!SUPPORTED_LOCALES.includes(lang)) {
      lang = DEFAULT_LANG;
    }
    storeLang(lang);
    saveOriginals();

    if (lang === DEFAULT_LANG) {
      restoreOriginals();
      return Promise.resolve();
    }

    document.documentElement.lang = lang;
    return loadLocale(lang)
      .then(function (messages) {
        applyTranslations(lang, messages);
      })
      .catch(restoreOriginals);
  }

  function initLangSwitcher() {
    const buttons = document.querySelectorAll('.lang-switcher .lang-btn');
    if (!buttons.length) return;

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const lang = btn.getAttribute('data-lang');
        if (!lang) return;
        setLanguage(lang);
      });
    });
  }

  window.__i18nGet = function (key) {
    const val = getNested(currentMessages, key);
    return typeof val === 'string' ? val : null;
  };

  function init() {
    const initialLang = getStoredLang();
    setLanguage(initialLang).then(function () {
      initLangSwitcher();
    }).catch(function () {
      document.documentElement.classList.remove('i18n-pending');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

