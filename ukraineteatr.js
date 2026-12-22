/* UkraineTeatr для Lampa — робоча версія для lampa.mx */
(function () {
  'use strict';

  var PLUGIN_NAME = 'UkraineTeatr';
  var TMDB_KEY = ''; // ← TMDB API ключ (можна лишити пустим)

  var SOURCES = [
    { id: 'uakino',     name: 'UAKino',    host: 'https://uakino.best',    auth: false },
    { id: 'uaserials',  name: 'UASerials', host: 'https://uaserials.com',  auth: false },
    { id: 'uaflix',     name: 'UAFlix',    host: 'https://uafix.net',      auth: false },
    { id: 'klonua',     name: 'Klon UA',   host: 'https://klonua.com',     auth: false },
    { id: 'eneyida',    name: 'Eneyida',   host: 'https://eneyida.tv',     auth: false },
    { id: 'moviestape', name: 'MoviesTape',host: 'https://moviestape.lat', auth: false },
    { id: 'kinotron',   name: 'Kinotron',  host: 'https://kinotron.tv',    auth: false },
    { id: 'toloka',     name: 'Торенти | UA (Толока)', host: 'https://toloka.to', auth: true }
  ];

  var LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' +
      '<defs><linearGradient id="utg" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="#0057B7"/><stop offset="1" stop-color="#FFD700"/>' +
      '</linearGradient></defs>' +
      '<rect x="6" y="14" width="108" height="92" rx="10" fill="#111" stroke="url(#utg)" stroke-width="4"/>' +
      '<g fill="url(#utg)"><path d="M18 18 L44 18 L30 34 Z"/><path d="M44 18 L70 18 L56 34 Z"/>' +
      '<path d="M70 18 L96 18 L82 34 Z"/><path d="M96 18 L108 18 L108 34 Z"/></g>' +
      '<rect x="6" y="34" width="108" height="10" fill="#111"/>' +
      '<rect x="18" y="52" width="84" height="46" rx="6" fill="#1a1a1a" stroke="url(#utg)" stroke-width="3"/>' +
      '<circle cx="60" cy="75" r="14" fill="none" stroke="url(#utg)" stroke-width="3"/>' +
      '<path d="M56 68 L72 75 L56 82 Z" fill="url(#utg)"/>' +
    '</svg>';

  function fetchText(url, opts) {
    opts = opts || {};
    return fetch(url, {
      method: opts.method || 'GET',
      headers: Object.assign({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36'
      }, opts.headers || {}),
      body: opts.body || null,
      credentials: opts.credentials || 'include'
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  }
  function enc(s) { return encodeURIComponent(String(s || '').trim()); }
  function stripTags(s) { return String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
  function tShow(msg) {
    if (window.Lampa && Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(msg);
    else console.log(msg);
  }

  // ========== TMDB ==========
  function tmdbSearch(title, type, year) {
    if (!TMDB_KEY || !title) return Promise.resolve(null);
    var kind = type === 'serial' ? 'tv' : 'movie';
    var url = 'https://api.themoviedb.org/3/search/' + kind +
      '?api_key=' + TMDB_KEY + '&language=uk-UA&query=' + enc(title) + (year ? '&year=' + year : '');
    return fetchText(url).then(JSON.parse).then(function (j) {
      var r = (j.results && j.results[0]) || null;
      return r ? {
        title: r.title || r.name,
        original: r.original_title || r.original_name,
        year: (r.release_date || r.first_air_date || '').slice(0, 4),
        poster: r.poster_path ? 'https://image.tmdb.org/t/p/w500' + r.poster_path : null,
        overview: r.overview || ''
      } : null;
    }).catch(function () { return null; });
  }

  // ========== ПАРСЕРИ ==========
  function parseDleList(html, host) {
    var out = [], re = /<a\b[^>]*href="([^"]+)"[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(html))) {
      if (!/\/\d+-[^/]+\.html$/.test(m[1])) continue;
      if (out.some(function (i) { return i.url === m[1]; })) continue;
      var t = m[2].trim();
      out.push({ id: m[1], url: m[1], title: t, original: '',
        year: (t.match(/\((\d{4})\)/) || [])[1] || null, poster: null,
        type: /сезон|серіал/i.test(t) ? 'serial' : 'film' });
    }
    return out.slice(0, 30);
  }
  function parseDlePage(host, url) {
    return fetchText(url).then(function (html) {
      var title = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '');
      var poster = (html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || [])[1] || null;
      var iframes = [], re = /<iframe\b[^>]*src="([^"]+)"/gi, m;
      while ((m = re.exec(html))) iframes.push(m[1]);
      var voices = [], vre = /data-voice="([^"]+)"/gi;
      while ((m = vre.exec(html))) if (voices.indexOf(m[1]) < 0) voices.push(m[1]);
      var seasons = [], sre = /(?:сезон|season)[\s_-]*(\d+)/gi;
      while ((m = sre.exec(html))) if (seasons.indexOf(+m[1]) < 0) seasons.push(+m[1]);
      return { title: title, poster: poster, iframes: iframes, voices: voices, seasons: seasons.sort() };
    });
  }
  function parseGenericList(html, host) {
    var out = [], re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(html))) {
      var inner = stripTags(m[2]);
      if (!inner || inner.length < 2) continue;
      var href = m[1].indexOf('http') === 0 ? m[1] : host + m[1];
      if (out.some(function (i) { return i.url === href; })) continue;
      out.push({ id: href, url: href, title: inner, original: '',
        year: (inner.match(/\((\d{4})\)/) || [])[1] || null, poster: null,
        type: /сезон|серіал/i.test(inner) ? 'serial' : 'film' });
    }
    return out.slice(0, 30);
  }
  function parseTolokaList(html, host) {
    var out = [], re = /<a\b[^>]*href="([^"]*viewtopic\.php\?t=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(html))) {
      var title = stripTags(m[2]);
      if (!title || out.some(function (i) { return i.url === m[1]; })) continue;
      out.push({ id: m[1], url: host + m[1], title: title, original: '', year: null, poster: null, type: 'film' });
    }
    return out.slice(0, 30);
  }

  var PARSERS = {
    uakino:     { search: function (h, q) { return fetchText(h + '/index.php?do=search&subaction=search&story=' + enc(q)).then(function (x) { return parseDleList(x, h); }); }, details: parseDlePage },
    uaserials:  { search: function (h, q) { return fetchText(h + '/index.php?do=search&subaction=search&story=' + enc(q)).then(function (x) { return parseDleList(x, h); }); }, details: parseDlePage },
    uaflix:     { search: function (h, q) { return fetchText(h + '/search?q=' + enc(q)).then(function (x) { return parseGenericList(x, h); }); }, details: parseDlePage },
    klonua:     { search: function (h, q) { return fetchText(h + '/search?q=' + enc(q)).then(function (x) { return parseGenericList(x, h); }); }, details: parseDlePage },
    eneyida:    { search: function (h, q) { return fetchText(h + '/index.php?do=search&subaction=search&story=' + enc(q)).then(function (x) { return parseDleList(x, h); }); }, details: parseDlePage },
    moviestape: { search: function (h, q) { return fetchText(h + '/index.php?do=search&subaction=search&story=' + enc(q)).then(function (x) { return parseDleList(x, h); }); }, details: parseDlePage },
    kinotron:   { search: function (h, q) { return fetchText(h + '/index.php?do=search&subaction=search&story=' + enc(q)).then(function (x) { return parseDleList(x, h); }); }, details: parseDlePage },
    toloka:     { search: function (h, q) { return fetchText(h + '/tracker.php?nm=' + enc(q) + '&f=1&o=1&s=2').then(function (x) { return parseTolokaList(x, h); }); }, details: parseDlePage }
  };

  // ========== АВТОРИЗАЦІЯ ==========
  var AUTH = {};
  try { AUTH = JSON.parse(localStorage.getItem('ut_auth') || '{}'); } catch (e) { AUTH = {}; }

  function openLoginModal(source, onDone) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:100001;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:20px;max-width:420px;width:100%;color:#fff;';
    box.innerHTML =
      '<h3 style="margin:0 0 12px;display:flex;align-items:center;gap:8px;"><span style="width:32px;height:32px;">' + LOGO_SVG + '</span>' + source.name + '</h3>' +
      '<div style="margin-bottom:8px;"><label>Логін:</label><input id="ut-login" type="text" style="width:100%;padding:8px;margin-top:4px;border-radius:6px;border:1px solid #444;background:#222;color:#fff;"></div>' +
      '<div style="margin-bottom:8px;"><label>Пароль:</label><input id="ut-pass" type="password" style="width:100%;padding:8px;margin-top:4px;border-radius:6px;border:1px solid #444;background:#222;color:#fff;"></div>' +
      '<div style="text-align:right;margin-top:12px;">' +
        '<button id="ut-cancel" style="padding:8px 14px;border-radius:6px;background:#333;color:#fff;border:none;cursor:pointer;margin-right:6px;">Скасувати</button>' +
        '<button id="ut-ok" style="padding:8px 14px;border-radius:6px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-weight:700;border:none;cursor:pointer;">Увійти</button>' +
      '</div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    box.querySelector('#ut-cancel').onclick = function () { overlay.remove(); };
    box.querySelector('#ut-ok').onclick = function () {
      var l = box.querySelector('#ut-login').value.trim();
      var p = box.querySelector('#ut-pass').value.trim();
      if (!l || !p) return tShow('Заповніть поля');
      AUTH[source.id] = { login: l, pass: p };
      try { localStorage.setItem('ut_auth', JSON.stringify(AUTH)); } catch (e) {}
      tShow('Вхід збережено: ' + source.name);
      overlay.remove();
      if (onDone) onDone();
    };
  }
  function openLoginChooser() {
    var s = SOURCES.filter(function (x) { return x.auth; })[0];
    if (!s) return tShow('Немає джерел з авторизацією');
    openLoginModal(s);
  }

  // ========== РЕЄСТРАЦІЯ В «ДЖЕРЕЛО» ==========
  // ГОЛОВНЕ ВИПРАВЛЕННЯ: Lampa.Source.add — саме він додає пункт у меню "Джерело"
  function registerSource() {
    if (!window.Lampa) return;
    if (Lampa.Source && typeof Lampa.Source.add === 'function') {
      try {
        Lampa.Source.add({
          title: PLUGIN_NAME,
          name: PLUGIN_NAME,
          icon: '<span style="display:inline-block;width:40px;height:40px;">' + LOGO_SVG + '</span>',
          onClick: function () { openMainPanel(); }
        });
        console.log('[UkraineTeatr] registered in Source');
      } catch (e) {
        console.warn('[UkraineTeatr] Source.add failed:', e);
      }
    }
  }

  // ========== РЕЄСТРАЦІЯ В НАЛАШТУВАННЯХ ==========
  function registerSettings() {
    if (!window.Lampa || !Lampa.SettingsApi) return;
    try {
      Lampa.SettingsApi.addParam({
        component: 'ukraineteatr',
        param: { name: 'ukraineteatr_open', type: 'button' },
        field: {
          name: PLUGIN_NAME,
          description: 'Українські джерела: фільми, серіали, торенти',
          field: {
            render: function (el) {
              el.innerHTML = '<div style="display:flex;align-items:center;gap:8px;"><span style="width:36px;height:36px;">' + LOGO_SVG + '</span><span>' + PLUGIN_NAME + '</span></div>';
              el.onclick = function () { openMainPanel(); };
            }
          }
        }
      });
      Lampa.SettingsApi.addParam({
        component: 'ukraineteatr',
        param: { name: 'ukraineteatr_login', type: 'button' },
        field: {
          name: 'Вхід (логін)',
          description: 'Авторизація для Toloka та інших',
          field: {
            render: function (el) {
              el.innerHTML = '<div>Вхід</div>';
              el.onclick = function () { openLoginChooser(); };
            }
          }
        }
      });
      console.log('[UkraineTeatr] registered in Settings');
    } catch (e) {
      console.warn('[UkraineTeatr] SettingsApi failed:', e);
    }
  }

  // ========== КНОПКА В КАРТЦІ ФІЛЬМУ ==========
  function attachCardButton() {
    if (!window.Lampa || !Lampa.Listener) return;
    Lampa.Listener.follow('full', function (e) {
      if (e.type !== 'complite') return;
      var obj = e.object && e.object.data;
      if (!obj) return;
      var container = document.querySelector('.full-start-new__buttons') || document.querySelector('.full-start__buttons');
      if (!container || container.querySelector('.ut-open-btn')) return;
      var btn = document.createElement('div');
      btn.className = 'ut-open-btn';
      btn.innerHTML = '<span style="width:28px;height:28px;display:inline-block;vertical-align:middle;">' + LOGO_SVG + '</span> <span>' + PLUGIN_NAME + '</span>';
      btn.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 14px;margin:6px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border-radius:8px;cursor:pointer;font-weight:700;';
      btn.onclick = function () {
        var title = obj.title || obj.name || '';
        var year = obj.year || (obj.release_date || '').slice(0, 4);
        var type = obj.name ? 'serial' : 'film';
        openSourcePicker(title, year, type);
      };
      container.appendChild(btn);
    });
  }

  // ========== ГОЛОВНА ПАНЕЛЬ ==========
  function openMainPanel() {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:900px;width:100%;color:#fff;max-height:85vh;overflow:auto;';
    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' +
        '<div style="width:40px;height:40px;">' + LOGO_SVG + '</div>' +
        '<h2 style="margin:0;">' + PLUGIN_NAME + '</h2>' +
        '<button id="ut-close" style="margin-left:auto;padding:6px 12px;background:#333;color:#fff;border:none;border-radius:6px;cursor:pointer;">✕</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
        '<input id="ut-search" placeholder="Назва фільму/серіалу…" style="flex:1;padding:10px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;">' +
        '<button id="ut-search-btn" style="padding:10px 16px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🔍 Пошук</button>' +
      '</div>' +
      '<div id="ut-results"></div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    box.querySelector('#ut-close').onclick = function () { overlay.remove(); };
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };

    var go = function () {
      var q = box.querySelector('#ut-search').value.trim();
      if (!q) return tShow('Введіть запит');
      runSearchAll(q, box.querySelector('#ut-results'));
    };
    box.querySelector('#ut-search-btn').onclick = go;
    box.querySelector('#ut-search').onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }

  function runSearchAll(query, container) {
    container.innerHTML = '<div style="padding:12px;color:#aaa;">Пошук…</div>';
    Promise.all(SOURCES.map(function (src) {
      var p = PARSERS[src.id];
      if (!p) return Promise.resolve([]);
      return p.search(src.host, query).catch(function () { return []; })
        .then(function (items) { return items.map(function (i) { i.source = src.id; return i; }); });
    })).then(function (all) {
      var flat = [].concat.apply([], all);
      container.innerHTML = '';
      if (!flat.length) { container.innerHTML = '<div style="padding:12px;color:#888;">Нічого не знайдено</div>'; return; }
      flat.forEach(function (it) {
        var src = SOURCES.filter(function (s) { return s.id === it.source; })[0];
        var el = document.createElement('div');
        el.style.cssText = 'display:flex;gap:10px;padding:10px;border-bottom:1px solid #222;cursor:pointer;';
        el.innerHTML = '<div style="flex:1;font-weight:700;">' + it.title + ' ' + (it.year ? '(' + it.year + ')' : '') +
          '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-size:11px;font-weight:700;margin-left:6px;">' + (src ? src.name : it.source) + '</span></div>';
        el.onclick = function () { openDetails(src, it); };
        container.appendChild(el);
      });
    }).catch(function (e) {
      container.innerHTML = '<div style="padding:12px;color:#f66;">Помилка: ' + e.message + '</div>';
    });
  }

  // ========== ФІЛЬТР ДЖЕРЕЛ ==========
  function openSourcePicker(title, year, type) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:750px;width:100%;color:#fff;max-height:85vh;overflow:auto;';
    box.innerHTML = '<h3 style="margin:0 0 12px;display:flex;align-items:center;gap:8px;">' +
      '<span style="width:32px;height:32px;">' + LOGO_SVG + '</span>' + PLUGIN_NAME + ' — ' + title + '</h3>';
    var toolbar = document.createElement('div');
    toolbar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;';
    var results = document.createElement('div');

    SOURCES.forEach(function (src) {
      var chip = document.createElement('div');
      chip.textContent = src.name;
      chip.style.cssText = 'padding:4px 10px;border-radius:16px;background:#222;color:#fff;border:1px solid #444;cursor:pointer;font-size:13px;';
      chip.onclick = function () {
        Array.from(toolbar.children).forEach(function (c) { c.style.background = '#222'; c.style.color = '#fff'; });
        chip.style.background = 'linear-gradient(90deg,#0057B7,#FFD700)'; chip.style.color = '#111';
        if (src.auth && !AUTH[src.id]) return openLoginModal(src, function () { load(src); });
        load(src);
      };
      toolbar.appendChild(chip);
    });

    function load(src) {
      results.innerHTML = '<div style="padding:12px;color:#aaa;">Завантаження…</div>';
      var p = PARSERS[src.id];
      p.search(src.host, title).then(function (items) {
        results.innerHTML = '';
        if (!items.length) { results.innerHTML = '<div style="padding:12px;color:#888;">Нічого не знайдено</div>'; return; }
        var seasons = [];
        items.forEach(function (i) { var m = (i.title.match(/сезон\s*(\d+)/i) || [])[1]; if (m) seasons.push(+m); });
        seasons = Array.from(new Set(seasons)).sort();
        if (seasons.length) {
          var sbar = document.createElement('div');
          sbar.style.cssText = 'margin-bottom:8px;';
          sbar.innerHTML = '<label>Сезон: </label><select id="ut-season-sel" style="background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:6px;padding:4px 8px;">' +
            '<option value="">Усі</option>' + seasons.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') + '</select>';
          sbar.querySelector('select').onchange = function (e) {
            var v = e.target.value;
            Array.from(results.querySelectorAll('.ut-item')).forEach(function (el) {
              el.style.display = (!v || el.dataset.season === v) ? '' : 'none';
            });
          };
          results.appendChild(sbar);
        }
        items.forEach(function (it) {
          var el = document.createElement('div');
          el.className = 'ut-item';
          el.dataset.season = (it.title.match(/сезон\s*(\d+)/i) || [])[1] || '';
          el.style.cssText = 'padding:10px;border-bottom:1px solid #222;cursor:pointer;';
          el.textContent = it.title + ' ' + (it.year ? '(' + it.ylid #444;background:#222;color:#fff;"></div>' +
      '<div style="margin-bottom:8px;"><label>Пароль:</label><input id="ut-pass" type="password" style="width:100%;padding:8px;margin-top:4px;border-radius:6px;border:1px solid #444;background:#222;color:#fff;"></div>' +
      '<div style="text-align:right;margin-top:12px;">' +
        '<button id="ut-login-cancel" style="padding:8px 14px;border-radius:6px;background:#333;color:#fff;border:none;cursor:pointer;margin-right:6px;">Скасувати</button>' +
        '<button id="ut-login-ok" style="padding:8px 14px;border-radius:6px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-weight:700;border:none;cursor:pointer;">Увійти</button>' +
      '</div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    box.querySelector('#ut-login-cancel').onclick = function () { overlay.remove(); };
    box.querySelector('#ut-login-ok').onclick = function () {
      var login = box.querySelector('#ut-login').value.trim();
      var pass = box.querySelector('#ut-pass').value.trim();
      if (!login || !pass) return Lampa.Noty.show('Заповніть логін і пароль');
      AUTH[source.id] = { login: login, pass: pass };
      saveAuth();
      overlay.remove();
      Lampa.Noty.show('Вхід збережено для ' + source.name);
      if (onDone) onDone();
    };
  }

  // ========== ІНТЕГРАЦІЯ З LAMPA ==========
  function registerSettings() {
    if (!window.Lampa || !Lampa.SettingsApi) return;

    // 1) Реєстрація у списку налаштувань
    Lampa.SettingsApi.addComponent({
      component: 'ukraineteatr',
      name: PLUGIN_NAME,
      icon: '<span style="display:inline-block;width:24px;height:24px;">' + LOGO_SVG + '</span>'
    });

    // 2) Пункт у компоненті — відкриває панель
    Lampa.SettingsApi.addParam({
      component: 'ukraineteatr',
      param: { name: 'ut_open', type: 'button' },
      field: {
        name: 'Відкрити UkraineTeatr',
        description: 'Пошук по українських джерелах',
        onClick: function () { openMainPanel(); }
      }
    });

    // 3) Кнопка входу
    Lampa.SettingsApi.addParam({
      component: 'ukraineteatr',
      param: { name: 'ut_login', type: 'button' },
      field: {
        name: 'Вхід (логін)',
        description: 'Авторизація на джерелах',
        onClick: function () { openLoginChooser(); }
      }
    });
  }

  function openLoginChooser() {
    var sourcesWithAuth = SOURCES.filter(function (s) { return s.auth; });
    if (!sourcesWithAuth.length) return Lampa.Noty.show('Немає джерел з авторизацією');
    var source = sourcesWithAuth[0];
    openLoginModal(source, function () {});
  }

  // ========== РЕЄСТРАЦІЯ У «ДЖЕРЕЛО» ==========
  function registerSource() {
    if (!window.Lampa || !Lampa.Manifest) return;
    try {
      if (Lampa.Manifest.plugins && Lampa.Manifest.plugins.add) {
        Lampa.Manifest.plugins.add({
          name: PLUGIN_NAME,
          icon: LOGO_SVG,
          description: 'Українські фільми та серіали',
          onClick: function () { openMainPanel(); }
        });
      }
    } catch (e) {}

    // Перехоплення кнопки «Джерело» в картці
    if (Lampa.Listener) {
      Lampa.Listener.follow('full', function (e) {
        if (e.type !== 'complite') return;
        var obj = e.object && e.object.data;
        if (!obj) return;
        addSourceButton(obj);
      });
    }
  }

  function addSourceButton(movie) {
    var title = movie.title || movie.name;
    var year = movie.year || (movie.release_date || '').slice(0, 4);
    var type = movie.name ? 'serial' : 'film';
    var container = document.querySelector('.full-start-new__buttons') || document.querySelector('.full-start__buttons');
    if (!container) return;
    if (container.querySelector('.ut-open-btn')) return;

    var btn = document.createElement('div');
    btn.className = 'ut-open-btn';
    btn.innerHTML = LOGO_SVG + ' <span>' + PLUGIN_NAME + '</span>';
    btn.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 14px;margin:6px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border-radius:8px;cursor:pointer;font-weight:700;';
    btn.querySelector('svg').style.cssText = 'width:28px;height:28px;';
    btn.onclick = function () { openSourcePicker(movie, title, year, type); };
    container.appendChild(btn);
  }

  // ========== ГОЛОВНА ПАНЕЛЬ ==========
  function openMainPanel() {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:900px;width:100%;color:#fff;max-height:85vh;overflow:auto;';
    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' +
        '<div style="width:40px;height:40px;">' + LOGO_SVG + '</div>' +
        '<h2 style="margin:0;">' + PLUGIN_NAME + '</h2>' +
        '<button id="ut-close" style="margin-left:auto;padding:6px 12px;background:#333;color:#fff;border:none;border-radius:6px;cursor:pointer;">✕</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
        '<input id="ut-search" placeholder="Введіть назву фільму або серіалу…" style="flex:1;padding:10px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;">' +
        '<button id="ut-search-btn" style="padding:10px 16px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🔍 Пошук</button>' +
      '</div>' +
      '<div id="ut-results"></div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    box.querySelector('#ut-close').onclick = function () { overlay.remove(); };
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };

    var doSearch = function () {
      var q = box.querySelector('#ut-search').value.trim();
      if (!q) return Lampa.Noty.show('Введіть запит');
      loadResultsAll(q, box.querySelector('#ut-results'));
    };
    box.querySelector('#ut-search-btn').onclick = doSearch;
    box.querySelector('#ut-search').onkeydown = function (e) { if (e.key === 'Enter') doSearch(); };
  }

  // ========== ПОШУК ПО ВСІХ ДЖЕРЕЛАХ ==========
  function loadResultsAll(query, container) {
    container.innerHTML = '<div style="padding:12px;color:#aaa;">Пошук…</div>';
    Promise.all(SOURCES.map(function (src) {
      var p = PARSERS[src.parser];
      if (!p) return Promise.resolve([]);
      return p.search(src.host, query).catch(function () { return []; })
        .then(function (items) { return items.map(function (i) { i.source = src.id; return i; }); });
    })).then(function (all) {
      var flat = [].concat.apply([], all);
      container.innerHTML = '';
      if (!flat.length) { container.innerHTML = '<div style="padding:12px;color:#888;">Нічого не знайдено</div>'; return; }
      flat.forEach(function (it) {
        var src = SOURCES.filter(function (s) { return s.id === it.source; })[0];
        var el = document.createElement('div');
        el.style.cssText = 'display:flex;gap:10px;padding:10px;border-bottom:1px solid #222;cursor:pointer;';
        el.innerHTML =
          '<div style="flex:1;">' +
            '<div style="font-weight:700;">' + it.title + ' ' + (it.year ? '(' + it.year + ')' : '') +
              '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-size:11px;font-weight:700;margin-left:6px;">' + (src ? src.name : it.source) + '</span>' +
            '</div>' +
          '</div>';
        el.onclick = function () { openDetails(src, it); };
        container.appendChild(el);
      });
    }).catch(function (e) {
      container.innerHTML = '<div style="padding:12px;color:#f66;">Помилка: ' + e.message + '</div>';
    });
  }

  // ========== ФІЛЬТР ДЖЕРЕЛ ==========
  function openSourcePicker(movie, title, year, type) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:700px;width:100%;color:#fff;max-height:80vh;overflow:auto;';
    box.innerHTML = '<h3 style="margin:0 0 12px;display:flex;align-items:center;gap:8px;">' +
      '<div style="width:32px;height:32px;">' + LOGO_SVG + '</div>' + PLUGIN_NAME + ' — ' + title + '</h3>';
    var toolbar = document.createElement('div');
    toolbar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;';

    SOURCES.forEach(function (src) {
      var chip = document.createElement('div');
      chip.textContent = src.name;
      chip.style.cssText = 'padding:4px 10px;border-radius:16px;background:#222;color:#fff;border:1px solid #444;cursor:pointer;font-size:13px;';
      chip.onclick = function () {
        Array.from(toolbar.children).forEach(function (c) { c.style.background = '#222'; c.style.color = '#fff'; });
        chip.style.background = 'linear-gradient(90deg,#0057B7,#FFD700)'; chip.style.color = '#111';
        if (src.auth && !AUTH[src.id]) return openLoginModal(src, function () { loadBySource(src); });
        loadBySource(src);
      };
      toolbar.appendChild(chip);
    });

    box.appendChild(toolbar);
    var results = document.createElement('div');
    box.appendChild(results);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };

    function loadBySource(src) {
      results.innerHTML = '<div style="padding:12px;color:#aaa;">Завантаження…</div>';
      var p = PARSERS[src.parser];
      p.search(src.host, title).then(function (items) {
        results.innerHTML = '';
        if (!items.length) { results.innerHTML = '<div style="padding:12px;color:#888;">Нічого не знайдено</div>'; return; }
        // Фільтр сезону
        var seasons = [];
        items.forEach(function (i) { var m = (i.title.match(/сезон\s*(\d+)/i) || [])[1]; if (m) seasons.push(+m); });
        seasons = Array.from(new Set(seasons)).sort();
        if (seasons.length) {
          var sbar = document.createElement('div');
          sbar.style.cssText = 'margin-bottom:8px;';
          sbar.innerHTML = '<label>Сезон: </label><select id="ut-season-sel" style="background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:6px;padding:4px 8px;">' +
            '<option value="">Усі</option>' + seasons.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') + '</select>';
          sbar.querySelector('select').onchange = function (e) {
            var v = e.target.value;
            Array.from(results.querySelectorAll('.ut-item')).forEach(function (el) {
              var s = el.dataset.season || '';
              el.style.display = (!v || s === v) ? '' : 'none';
            });
          };
          results.appendChild(sbar);
        }
        items.forEach(function (it) {
          var m = (it.title.match(/сезон\s*(\d+)/i) || [])[1] || '';
          var el = document.createElement('div');
          el.className = 'ut-item';
          el.dataset.season = m;
          el.style.cssText = 'padding:10px;border-bottom:1px solid #222;cursor:pointer;';
          el.textContent = it.title + ' ' + (it.year ? '(' + it.year + ')' : '');
          el.onclick = function () { openDetails(src, it); };
          results.appendChild(el);
        });
      }).catch(function (e) {
        results.innerHTML = '<div style="padding:12px;color:#f66;">Помилка: ' + e.message + '</div>';
      });
    }
  }

  // ========== ДЕТАЛІ ==========
  function openDetails(src, item) {
    var p = PARSERS[src.parser];
    p.details(src.host, item.url).then(function (d) {
      var overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:10001;display:flex;align-items:center;justify-content:center;padding:20px;';
      var box = document.createElement('div');
      box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:700px;width:100%;color:#fff;max-height:80vh;overflow:auto;';
      var html = '<h3 style="margin:0 0 8px;">' + (d.title || item.title) + '</h3>';
      if (d.voices && d.voices.length) {
        html += '<div><b>Озвучка:</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">' +
          d.voices.map(function (v, i) { return '<div class="ut-chip' + (i === 0 ? ' active' : '') + '" data-voice="' + v + '" style="padding:4px 10px;border-radius:16px;background:' + (i === 0 ? 'linear-gradient(90deg,#0057B7,#FFD700)' : '#222') + ';color:' + (i === 0 ? '#111' : '#fff') + ';cursor:pointer;font-size:13px;">' + v + '</div>'; }).join('') +
          '</div></div>';
      }
      if (d.seasons && d.seasons.length) {
        html += '<div style="margin-top:8px;"><b>Сезон:</b> <select class="ut-season" style="background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:6px;padding:4px 8px;">' +
          d.seasons.map(function (s) { return '<option value="' + s + '">' + s + '</option>'; }).join('') + '</select></div>';
      }
      if (d.iframes && d.iframes.length) {
        html += '<div style="margin-top:8px;"><b>Плеєр:</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">' +
          d.iframes.map(function (u, i) { return '<div class="ut-chip" data-player="' + u + '" style="padding:4px 10px;border-radius:16px;background:#222;color:#fff;cursor:pointer;font-size:13px;">Плеєр ' + (i + 1) + '</div>'; }).join('') +
          '</div></div>';
      }
      if (d.magnet) html += '<div style="margin-top:8px;"><b>Magnet:</b> <a href="' + d.magnet + '" style="color:#FFD700;">Завантажити</a></div>';
      html += '<div style="margin-top:12px;text-align:right;"><button id="ut-play" style="padding:10px 16px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-weight:700;border:none;border-radius:8px;cursor:pointer;">▶ Дивитися</button></div>';
      box.innerHTML = html;
      box.querySelectorAll('.ut-chip').forEach(function (c) {
        c.onclick = function () {
          var grp = c.dataset.voice ? '[data-voice]' : '[data-player]';
          box.querySelectorAll(grp).forEach(function (x) { x.style.background = '#222'; x.style.color = '#fff'; });
          c.style.background = 'linear-gradient(90deg,#0057B7,#FFD700)'; c.style.color = '#111';
        };
      });
      box.querySelector('#ut-play').onclick = function () {
        var player = box.querySelector('[data-player]');
        var url = player ? player.dataset.player : (d.iframes[0] || '');
        if (url) { Lampa.Player.play({ title: d.title || item.title, url: url }); overlay.remove(); }
        else Lampa.Noty.show('Немає плеєра');
      };
      overlay.appendChild(box);
      document.body.appendChild(overlay);
      overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
    }).catch(function (e) { Lampa.Noty.show('Помилка: ' + e.message); });
  }

  // ========== СТАРТ ==========
  function start() {
    if (window.appready) { registerSettings(); registerSource(); }
    else {
      document.addEventListener('lampa:ready', function () { registerSettings(); registerSource(); });
      // Також пробуємо через інтервал (для різних версій Lampa)
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        if (window.Lampa && Lampa.SettingsApi) {
          clearInterval(iv);
          registerSettings();
          registerSource();
        }
        if (tries > 40) clearInterval(iv);
      }, 500);
    }
  }
  if (document.readyState === 'complete') start();
  else document.addEventListener('DOMContentLoaded', start);

  window.UkraineTeatr = {
    name: PLUGIN_NAME,
    logo: LOGO_SVG,
    sources: SOURCES,
    open: openMainPanel,
    login: openLoginChooser
  };
})();
