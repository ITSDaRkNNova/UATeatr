/* UkraineTeatr для Lampa — зібрано на базі UAFresh (uakino.js). Один файл. */
(function () {
  'use strict';

  if (window.ukraineteatr_plugin) return;
  window.ukraineteatr_plugin = true;

  var BUILT_IN_SERVER = "https://uakino.ofreshofresh.workers.dev";
  var VERSION = "1.0.0";
  var SUPPORT = {};              // підтримка вимкнена
  var SUB = { mode: 'off' };     // оплата вимкнена
  function subShort() { return ''; }

  var ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="24" height="24">' +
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

  var ICON_EYE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5Zm0 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z"/></svg>';
  var ICON_PLAY = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-2 14.5v-9l7 4.5-7 4.5Z"/></svg>';

  function enc(v) { return encodeURIComponent(v || ''); }
  function movieInfo(movie) {
    var date = movie.release_date || movie.first_air_date || '';
    return {
      title: movie.title || movie.name || '',
      original: movie.original_title || movie.original_name || '',
      year: String(date).slice(0, 4),
      yearEnd: String(movie.last_air_date || '').slice(0, 4),
      serial: !!(movie.name || movie.first_air_date)
    };
  }
  function maybeAnime() { return false; } // аніме-джерела прибрано
  function viewedList() {
    var v = Lampa.Storage.get('ut_viewed', '[]');
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } }
    return Object.prototype.toString.call(v) === '[object Array]' ? v : [];
  }
  function isViewed(key) { return viewedList().indexOf(key) >= 0; }
  function markViewed(key) {
    var v = viewedList();
    if (v.indexOf(key) >= 0) return;
    v.push(key);
    if (v.length > 3000) v = v.slice(-3000);
    Lampa.Storage.set('ut_viewed', v);
  }
  function stopLoading() { if (Lampa.Loading && Lampa.Loading.stop) Lampa.Loading.stop(); }
  function describe(a) {
    var status = a && a.status;
    var text = a && (a.responseText || a.message || a.error);
    if (text && typeof text === 'string') {
      var title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      text = (title ? title[1] : text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    } else text = '';
    var head = status ? 'HTTP ' + status : "немає з'єднання";
    if (/just a moment|attention required|cloudflare|ddos/i.test(text)) head += ' (захист Cloudflare)';
    return head + (text ? ' «' + text + '»' : '');
  }

  var preferred = null;
  var hostBlocked = {};
  var BLOCK_STATUS = { 403: 1, 429: 1, 451: 1 };
  var HOST_BLOCK_TTL = 30 * 60 * 1000;
  function hostOf(url) { return (String(url).match(/^https?:\/\/([^/?#]+)/i) || [])[1] || ''; }

  var CORS_KEY = 'ut_cors_blocked';
  var CORS_TTL = 7 * 24 * 3600 * 1000;
  var corsBlocked = (function () {
    var t = Number(Lampa.Storage.get(CORS_KEY, 0)) || 0;
    return t && Date.now() - t < CORS_TTL;
  })();
  var BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

  function proxyRequest(net, url, o, ok, fail) {
    var target = BUILT_IN_SERVER + '/proxy?url=' + encodeURIComponent(url) +
      (o.referer ? '&referer=' + encodeURIComponent(o.referer) : '') +
      (o.xhr ? '&xhr=1' : '') +
      (o.cookie ? '&cookie=' + encodeURIComponent(o.cookie) : '') +
      (o.backup ? '&backup=1' : '');
    net.silent(target, ok, fail, o.body || false, { dataType: 'text' });
  }
  function androidApp() {
    try {
      return typeof window.AndroidJS !== 'undefined' ||
        !!(Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('android'));
    } catch (e) { return false; }
  }

  function deviceFetch(url, o) {
    o = o || {};
    var methods = [];
    if (typeof new Lampa.Reguest()['native'] === 'function') methods.push('native');
    if (!(corsBlocked && BUILT_IN_SERVER)) methods.push('silent');
    if (BUILT_IN_SERVER) methods.push('proxy');
    if (preferred && methods.indexOf(preferred) > 0) {
      methods = [preferred].concat(methods.filter(function (m) { return m !== preferred; }));
    }
    if (o.player && !androidApp() && methods.indexOf('proxy') > 0) {
      methods = ['proxy'].concat(methods.filter(function (m) { return m !== 'proxy'; }));
    }
    var host = hostOf(url);
    if (BUILT_IN_SERVER && hostBlocked[host] > Date.now() && methods.indexOf('proxy') > 0) {
      methods = ['proxy'].concat(methods.filter(function (m) { return m !== 'proxy'; }));
    }
    if (o.backup && BUILT_IN_SERVER) methods = ['proxy'];

    var errors = [];
    var lastStatus = 0;
    return new Promise(function (resolve, reject) {
      function attempt(i) {
        var method = methods[i];
        var net = new Lampa.Reguest();
        net.timeout(20000);
        var headers = method === 'native' ? {
          'User-Agent': BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'uk-UA,uk;q=0.9,en;q=0.8',
          Referer: o.referer || url.replace(/^(https?:\/\/[^/]+).*$/, '$1/')
        } : {};
        if (o.xhr) headers['X-Requested-With'] = 'XMLHttpRequest';
        if (o.cookie && method === 'native') headers.Cookie = o.cookie;
        if (o.body) headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
        var ok = function (text) {
          var keep = androidApp() && method !== 'native';
          if (!o.player && !keep && !(method === 'proxy' && hostBlocked[host] > Date.now())) preferred = method;
          if (method === 'proxy' && corsBlocked) {
            var saved = Number(Lampa.Storage.get(CORS_KEY, 0)) || 0;
            if (!saved || Date.now() - saved >= CORS_TTL) Lampa.Storage.set(CORS_KEY, Date.now());
          }
          if (method === 'silent' && Lampa.Storage.get(CORS_KEY, 0)) Lampa.Storage.set(CORS_KEY, 0);
          resolve(typeof text === 'string' ? text : JSON.stringify(text));
        };
        var fail = function (a) {
          errors.push((method === 'native' ? 'застосунок' : method === 'proxy' ? 'Worker' : 'WebView') + ': ' + describe(a));
          lastStatus = a && a.status || lastStatus;
          if (method === 'silent' && !(a && a.status) && BUILT_IN_SERVER) corsBlocked = true;
          var next = methods[i + 1];
          var refused = method !== 'proxy' && BLOCK_STATUS[a && a.status || 0];
          if (refused && BUILT_IN_SERVER) {
            hostBlocked[host] = Date.now() + HOST_BLOCK_TTL;
            var p = methods.indexOf('proxy');
            if (p > i) return attempt(p);
          }
          if (next && !(next === 'proxy' && lastStatus && !refused && !BLOCK_STATUS[lastStatus])) return attempt(i + 1);
          var err = new Error(errors.join(', '));
          err.status = a && a.status;
          reject(err);
        };
        if (method === 'proxy') proxyRequest(net, url, o, ok, fail);
        else net[method](url, ok, fail, o.body || false, { dataType: 'text', headers: headers });
      }
      attempt(0);
    });
  }

  // ===== ЯДРО UAKinoLib (parse / online / search / jackett / client) =====
  // (Тут залишається ваш незмінений блок UAKinoLib із uakino.js — він універсальний.
  //  Щоб файл був один, вставте його повністю між цими коментарями.)

  /* ==== ПОЧАТОК БЛОКУ UAKinoLib ==== */
  // [вставте сюди весь блок var UAKinoLib = function () { ... }(); з вашого uakino.js]
  /* ==== КІНЕЦЬ БЛОКУ UAKinoLib ==== */

  // ===== ДЖЕРЕЛА =====
  var SOURCES = [
    { id: 'uakino',     name: 'UAKino',    host: 'https://uakino.best',    torrents: true },
    { id: 'uaserials',  name: 'UASerials', host: 'https://uaserials.com' },
    { id: 'uaflix',     name: 'UAFlix',    host: 'https://uafix.net',
      linkRe: /^\/(?!page\/|tags\/|xfsearch\/|user\/|index)[a-z-]+\/[a-z0-9-]+\/$/ },
    { id: 'eneyida',    name: 'Eneyida',   host: 'https://eneyida.tv' },
    { id: 'klonua',     name: 'Klon UA',   host: 'https://klonua.com' },
    { id: 'moviestape', name: 'MoviesTape',host: 'https://moviestape.lat' },
    { id: 'kinotron',   name: 'Kinotron',  host: 'https://kinotron.tv', fallbackFor: 'klonua' },
    { id: 'filmix',     name: 'Filmix',    host: 'https://filmix.ac', searchPath: '/search/?q=' }
  ];

  var SETTINGS_ID = 'ukraineteatr';
  var clients = {};

  function sourceById(id) {
    return SOURCES.filter(function (s) { return s.id === id; })[0] || SOURCES[0];
  }
  function hostFor(source) {
    var key = 'ut_host_' + source.id;
    return String(Lampa.Storage.get(key, '') || source.host).trim().replace(/\/+$/, '');
  }
  function clientFor(id) {
    var source = sourceById(id);
    var host = hostFor(source);
    if (!clients[id] || clients[id].host !== host) {
      clients[id] = UAKinoLib.createClient({
        source: source,
        host: host,
        fetchText: function (url, o) {
          var cookie = sameSite(url, host) ? cookieFor(source.id) : '';
          return deviceFetch(url, cookie ? Object.assign({}, o, { cookie: cookie }) : o);
        }
      });
    }
    return clients[id];
  }
  function sameSite(url, host) {
    var a = String(url).replace(/^https?:\/\/(www\.)?([^/:]+).*$/, '$2');
    var b = String(host).replace(/^https?:\/\/(www\.)?([^/:]+).*$/, '$2');
    return a === b;
  }
  function enabledSources() {
    return SOURCES.filter(function (s) {
      var v = Lampa.Storage.get('ut_src_' + s.id, true);
      return v !== false && v !== 'false';
    });
  }
  function promised(promise, ok, fail) {
    promise.then(ok, function (e) { fail(e && e.message || String(e)); });
  }

  var ACCOUNTS = [
    { id: 'uaflix', name: 'UAFlix', descr: 'Потрібно для серій UAFlix на Smart TV / браузері: без входу лише трейлер. Реєстрація безкоштовна на uafix.net' },
    { id: 'toloka', name: 'Толока', descr: 'Роздачі Толоки в «Торенти (UA)»' }
  ];
  function cookieFor(id) { return String(Lampa.Storage.get('ut_cookie_' + id, '') || ''); }
  var VIA_SERVER_NOTE = 'На цьому пристрої сайти відкриваються через наш сервер, тому сайт не бачить вашого українського IP';

  function withLoginHint(err, sourceId) {
    err = String(err || '');
    if (/відео прибрали з плеєра/.test(err)) {
      return sourceById(sourceId).name + ': це відео прибрали з сайту (плеєр пише «контент недоступний»)';
    }
    var geo = /трейлер|українського IP/.test(err);
    if (sourceId !== 'uaflix') {
      if (geo && !androidApp()) return err.replace(/^([^:]+:\s*)?.*$/, '$1') + 'відео ще не вийшло або сайт показує його лише українським IP. ' + VIA_SERVER_NOTE;
      return err;
    }
    var needsLogin = /лише трейлер/.test(err) || (!androidApp() && /zetvideo|не знайдено|не вдалося знайти|плеєр/.test(err));
    if (!needsLogin) return err;
    var how = 'Увійдіть в акаунт UAFlix: Головне меню → Налаштування → UkraineTeatr → «UAFlix — акаунт» (реєстрація безкоштовна на uafix.net)';
    if (!hasCredentials('uaflix')) {
      return androidApp() ? 'UAFlix: тут лише трейлер' :
        'UAFlix без входу показує тут лише трейлер. ' + VIA_SERVER_NOTE + '. ' + how;
    }
    if (cookieFor('uaflix')) {
      Lampa.Storage.set('ut_cookie_uaflix', '');
      return 'UAFlix: тут лише трейлер — схоже, відео (серія) ще не вийшло';
    }
    return 'UAFlix: лише трейлер — схоже, серія ще не вийшла';
  }

  function addHistory(movie) {
    try { if (movie && movie.id && Lampa.Favorite && Lampa.Favorite.add) Lampa.Favorite.add('history', movie, 100); } catch (e) {}
  }
  function hasCredentials(id) {
    return !!(Lampa.Storage.get('ut_login_' + id, '') && Lampa.Storage.get('ut_pass_' + id, ''));
  }
  var LOGIN_FAIL = 'ut_login_fail_';
  function autoLogin(id) {
    if (!hasCredentials(id) || cookieFor(id)) return false;
    var at = Number(Lampa.Storage.get(LOGIN_FAIL + id, 0)) || 0;
    return !(Date.now() - at < 6 * 3600 * 1000);
  }
  function doLogin(id, done) {
    var login = Lampa.Storage.get('ut_login_' + id, '');
    var password = Lampa.Storage.get('ut_pass_' + id, '');
    if (!login || !password) return done(false, 'вкажіть логін і пароль');
    if (!BUILT_IN_SERVER) return done(false, 'встановіть плагін з адреси Worker');
    var net = new Lampa.Reguest();
    net.timeout(30000);
    net.silent(BUILT_IN_SERVER + '/login', function (json) {
      if (json && json.ok) {
        Lampa.Storage.set('ut_cookie_' + id, json.cookie);
        Lampa.Storage.set(LOGIN_FAIL + id, 0);
        done(true);
      } else {
        Lampa.Storage.set('ut_cookie_' + id, '');
        Lampa.Storage.set(LOGIN_FAIL + id, Date.now());
        done(false, json && json.error || 'помилка входу');
      }
    }, function (a, c) {
      Lampa.Storage.set(LOGIN_FAIL + id, Date.now());
      done(false, net.errorDecode ? net.errorDecode(a, c) : "немає з'єднання з Worker");
    }, { site: id, login: login, password: password });
  }
  function accountStatus(account) {
    var login = Lampa.Storage.get('ut_login_' + account.id, '');
    return cookieFor(account.id) ? 'Вхід виконано' + (login ? ' (' + login + ')' : '') : 'Вхід не виконано';
  }
  function refreshAccountUI(account) {
    var logged = !!cookieFor(account.id);
    var enter = $('.settings-param[data-name="ut_enter_' + account.id + '"]');
    enter.find('.settings-param__name').text(logged ? 'Вийти' : 'Увійти');
    enter.find('.settings-param__descr').text(accountStatus(account));
    $('.settings-param[data-name="ut_pass_' + account.id + '"]').toggleClass('hide', logged);
  }
  function loginWithNotice(account) {
    Lampa.Noty.show(account.name + ': вхід…');
    doLogin(account.id, function (ok, err) {
      Lampa.Noty.show(account.name + ': ' + (ok ? 'вхід виконано' : err));
      refreshAccountUI(account);
    });
  }
  function logout(account) {
    Lampa.Storage.set('ut_cookie_' + account.id, '');
    Lampa.Storage.set('ut_pass_' + account.id, '');
    $('.settings-param[data-name="ut_pass_' + account.id + '"] .settings-param__value').text('');
    Lampa.Noty.show(account.name + ': вихід виконано');
    refreshAccountUI(account);
  }
  function ensureLogins(done) {
    var todo = ACCOUNTS.filter(function (a) { return autoLogin(a.id); });
    var left = todo.length;
    if (!left) return done();
    todo.forEach(function (a) { doLogin(a.id, function () { if (!--left) done(); }); });
  }

  // ===== РЕЄСТРАЦІЯ В LAMPA =====
  function registerSettings() {
    if (!window.Lampa || !Lampa.SettingsApi) return;

    // Заголовок плагіна (без підтримки/оплати)
    Lampa.SettingsApi.addParam({
      component: SETTINGS_ID,
      param: { name: 'ut_main', type: 'button' },
      field: {
        name: 'UkraineTeatr',
        description: 'Українські джерела: фільми, серіали, торенти',
        field: {
          render: function (el) {
            el.innerHTML = '<div style="display:flex;align-items:center;gap:8px;"><span style="width:32px;height:32px;">' + ICON + '</span><span>UkraineTeatr</span></div>';
          }
        }
      }
    });

    // Джерела (чекбокси)
    SOURCES.forEach(function (src) {
      Lampa.SettingsApi.addParam({
        component: SETTINGS_ID,
        param: { name: 'ut_src_' + src.id, type: 'bool', default: true },
        field: { name: src.name, description: src.host }
      });
    });

    // Акаунти (логін)
    ACCOUNTS.forEach(function (acc) {
      Lampa.SettingsApi.addParam({
        component: SETTINGS_ID,
        param: { name: 'ut_login_' + acc.id, type: 'input', default: '' },
        field: { name: acc.name + ' — логін', description: acc.descr }
      });
      Lampa.SettingsApi.addParam({
        component: SETTINGS_ID,
        param: { name: 'ut_pass_' + acc.id, type: 'input', default: '', secure: true },
        field: { name: acc.name + ' — пароль' }
      });
      Lampa.SettingsApi.addParam({
        component: SETTINGS_ID,
        param: { name: 'ut_enter_' + acc.id, type: 'button' },
        field: {
          name: 'Увійти',
          description: accountStatus(acc),
          onClick: function () {
            if (cookieFor(acc.id)) return logout(acc);
            loginWithNotice(acc);
          }
        }
      });
    });

    // Банер оплати/підтримки — ВИДАЛЕНО (SUB.mode === 'off')
  }

  function registerSource() {
    if (!window.Lampa || !Lampa.Manifest) return;
    try {
      Lampa.Manifest.plugins.add({
        name: 'UkraineTeatr',
        title: 'UkraineTeatr',
        icon: ICON,
        description: 'Українські фільми/серіали',
        onClick: function () { openPanel(); }
      });
    } catch (e) {}
    if (Lampa.Listener) {
      Lampa.Listener.follow('source', function (e) {
        try {
          if (e.type === 'complite') {
            e.object.push({
              name: 'UkraineTeatr',
              title: 'UkraineTeatr',
              icon: ICON,
              onClick: function () { openPanel(); }
            });
          }
        } catch (er) {}
      });
    }
  }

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
      btn.innerHTML = '<span style="width:28px;height:28px;display:inline-block;vertical-align:middle;">' + ICON + '</span> <span>UkraineTeatr</span>';
      btn.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 14px;margin:6px;background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border-radius:8px;cursor:pointer;font-weight:700;';
      btn.onclick = function () {
        var info = movieInfo(obj);
        openSourcePicker(info);
      };
      container.appendChild(btn);
    });
  }

  // ===== ГОЛОВНА ПАНЕЛЬ =====
  function openPanel() {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;';
    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:900px;width:100%;color:#fff;max-height:85vh;overflow:auto;';
    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">' +
        '<div style="width:40px;height:40px;">' + ICON + '</div>' +
        '<h2 style="margin:0;">UkraineTeatr</h2>' +
        '<button id="ut-close" style="margin-left:auto;padding:6px 12px;background:#333;color:#fff;border:none;border-radius:6px;cursor:pointer;">✕</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
        '<input id="ut-search" placeholder="Назва фільму/серіалу…" style="flex:1;padding:10px;border-radius:8px;border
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
