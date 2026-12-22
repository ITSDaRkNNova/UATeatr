/* UkraineTeatr для Lampa — плагін джерел українською */
(function () {
  'use strict';

  // ============================================================
  //  КОНФІГ
  // ============================================================
  var PLUGIN_NAME = 'UkraineTeatr';
  var TMDB_API = 'https://api.themoviedb.org/3';
  var TMDB_IMG = 'https://image.tmdb.org/t/p/w500';
  var TMDB_KEY = 'YOUR_TMDB_API_KEY'; // <-- вставте свій ключ

  var SOURCES = [
    { id: 'uakino',    name: 'UAKino',    host: 'https://uakino.best',      type: 'online', parser: 'uakino' },
    { id: 'uaserials', name: 'UASerials', host: 'https://uaserials.com',    type: 'online', parser: 'uaserials' },
    { id: 'uaflix',    name: 'UAFlix',    host: 'https://uafix.net',        type: 'online', parser: 'uaflix' },
    { id: 'klonua',    name: 'Klon UA',   host: 'https://klonua.com',       type: 'online', parser: 'klonua' },
    { id: 'eneyida',   name: 'Eneyida',   host: 'https://eneyida.tv',       type: 'online', parser: 'eneyida' },
    { id: 'moviestape',name: 'MoviesTape',host: 'https://moviestape.lat',   type: 'online', parser: 'moviestape' },
    { id: 'kinotron',  name: 'Kinotron',  host: 'https://kinotron.tv',      type: 'online', parser: 'kinotron' },
    { id: 'toloka',    name: 'Торенти | UA (Толока)', host: 'https://toloka.to', type: 'torrent', parser: 'toloka' }
  ];

  // ============================================================
  //  ЛОГОТИП (SVG кінохлопавка)
  // ============================================================
  var LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">' +
      '<defs>' +
        '<linearGradient id="utg" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#0057B7"/>' +
          '<stop offset="1" stop-color="#FFD700"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<rect x="6" y="14" width="108" height="92" rx="10" fill="#111" stroke="url(#utg)" stroke-width="4"/>' +
      '<g fill="url(#utg)">' +
        '<path d="M18 18 L44 18 L30 34 Z"/>' +
        '<path d="M44 18 L70 18 L56 34 Z"/>' +
        '<path d="M70 18 L96 18 L82 34 Z"/>' +
        '<path d="M96 18 L108 18 L108 34 L108 34 Z"/>' +
      '</g>' +
      '<rect x="6" y="34" width="108" height="10" fill="#111"/>' +
      '<rect x="18" y="52" width="84" height="46" rx="6" fill="#1a1a1a" stroke="url(#utg)" stroke-width="3"/>' +
      '<circle cx="60" cy="75" r="14" fill="none" stroke="url(#utg)" stroke-width="3"/>' +
      '<path d="M56 68 L72 75 L56 82 Z" fill="url(#utg)"/>' +
    '</svg>';

  // ============================================================
  //  УТИЛІТИ
  // ============================================================
  function fetchText(url, opts) {
    opts = opts || {};
    return fetch(url, {
      method: opts.method || 'GET',
      headers: Object.assign({
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8'
      }, opts.headers || {}),
      body: opts.body || null
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  }

  function encode(s) { return encodeURIComponent(String(s || '').trim()); }

  function decodeEntities(s) {
    return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) {
      if (e[0] === '#') {
        var code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return isFinite(code) ? String.fromCharCode(code) : m;
      }
      var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
      return map[e.toLowerCase()] || m;
    });
  }
  function stripTags(s) { return decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(); }

  // ============================================================
  //  TMDB (постери)
  // ============================================================
  function tmdbSearch(title, type, year) {
    if (!title) return Promise.resolve(null);
    var kind = type === 'serial' ? 'tv' : 'movie';
    var url = TMDB_API + '/search/' + kind + '?api_key=' + TMDB_KEY +
      '&language=uk-UA&query=' + encode(title) + (year ? '&year=' + year : '');
    return fetchText(url).then(function (t) { return JSON.parse(t); })
      .then(function (j) {
        var r = (j.results && j.results[0]) || null;
        return r ? {
          title: r.title || r.name,
          original: r.original_title || r.original_name,
          year: (r.release_date || r.first_air_date || '').slice(0, 4),
          poster: r.poster_path ? TMDB_IMG + r.poster_path : null,
          backdrop: r.backdrop_path ? 'https://image.tmdb.org/t/p/original' + r.backdrop_path : null,
          overview: r.overview || ''
        } : null;
      }).catch(function () { return null; });
  }

  // ============================================================
  //  ПАРСЕРИ (заготовки під кожен сайт)
  //  Кожна функція повертає Promise<Array<{id,title,original,year,poster,url,type}>>
  // ============================================================
  var PARSERS = {
    // UAKino (DLE-подібна структура; використовуємо логіку з uakino.js)
    uakino: {
      search: function (host, q) {
        var url = host + '/index.php?do=search&subaction=search&story=' + encode(q);
        return fetchText(url).then(function (html) { return parseDleList(html, host); });
      },
      details: function (host, url) { return parseDlePage(host, url); }
    },
    uaserials: {
      search: function (host, q) {
        var url = host + '/index.php?do=search&subaction=search&story=' + encode(q);
        return fetchText(url).then(function (html) { return parseDleList(html, host); });
      },
      details: function (host, url) { return parseDlePage(host, url); }
    },
    uaflix: {
      search: function (host, q) {
        var url = host + '/search?q=' + encode(q);
        return fetchText(url).then(function (html) { return parseGenericList(html, host); });
      },
      details: function (host, url) { return parseGenericPage(host, url); }
    },
    klonua: {
      search: function (host, q) {
        var url = host + '/search?q=' + encode(q);
        return fetchText(url).then(function (html) { return parseGenericList(html, host); });
      },
      details: function (host, url) { return parseGenericPage(host, url); }
    },
    eneyida: {
      search: function (host, q) {
        var url = host + '/index.php?do=search&subaction=search&story=' + encode(q);
        return fetchText(url).then(function (html) { return parseDleList(html, host); });
      },
      details: function (host, url) { return parseDlePage(host, url); }
    },
    moviestape: {
      search: function (host, q) {
        var url = host + '/index.php?do=search&subaction=search&story=' + encode(q);
        return fetchText(url).then(function (html) { return parseDleList(html, host); });
      },
      details: function (host, url) { return parseDlePage(host, url); }
    },
    kinotron: {
      search: function (host, q) {
        var url = host + '/index.php?do=search&subaction=search&story=' + encode(q);
        return fetchText(url).then(function (html) { return parseDleList(html, host); });
      },
      details: function (host, url) { return parseDlePage(host, url); }
    },
    toloka: {
      // Толока — торент-трекер. Використовуємо вкладку "Торенти" + фільтри
      search: function (host, q) {
        var url = host + '/tracker.php?nm=' + encode(q) +
          '&f=1&o=1&s=2&tm=-1&ts=-1&ta=-1&tt=-1&hk=-1';
        return fetchText(url).then(function (html) { return parseTolokaList(html, host); });
      },
      details: function (host, url) { return parseTolokaPage(host, url); }
    }
  };

  // ---- Спільні парсери ----
  function parseDleList(html, host) {
    var out = [];
    var re = /<a\b[^>]*href="([^"]+)"[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(html))) {
      var href = m[1], title = decodeEntities(m[2]);
      if (!/\/\d+-[^/]+\.html$/.test(href)) continue;
      if (out.some(function (i) { return i.url === href; })) continue;
      out.push({
        id: href, url: href, title: title, original: '',
        year: (title.match(/\((\d{4})\)/) || [])[1] || null,
        poster: null, type: /сезон|серіал/i.test(title) ? 'serial' : 'film'
      });
    }
    return out.slice(0, 30);
  }

  function parseGenericList(html, host) {
    var out = [];
    var re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = re.exec(html))) {
      var href = m[1], inner = stripTags(m[2]);
      if (!inner || inner.length < 2 || /^https?:/.test(href) === false && href.indexOf('/') !== 0) continue;
      if (out.some(function (i) { return i.url === href; })) continue;
      out.push({
        id: href, url: href.indexOf('http') === 0 ? href : host + href,
        title: inner, original: '',
        year: (inner.match(/\((\d{4})\)/) || [])[1] || null,
        poster: null, type: /сезон|серіал/i.test(inner) ? 'serial' : 'film'
      });
    }
    return out.slice(0, 30);
  }

  function parseDlePage(host, url) {
    return fetchText(url).then(function (html) {
      var title = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '');
      var poster = (html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || [])[1] || null;
      var iframes = [];
      var re = /<iframe\b[^>]*src="([^"]+)"/gi, m;
      while ((m = re.exec(html))) iframes.push(m[1]);
      var voices = [];
      var vre = /data-voice="([^"]+)"/gi;
      while ((m = vre.exec(html))) if (!voices.includes(m[1])) voices.push(m[1]);
      var seasons = [];
      var sre = /(?:сезон|season)[\s_-]*(\d+)/gi;
      while ((m = sre.exec(html))) if (!seasons.includes(+m[1])) seasons.push(+m[1]);
      return { title: title, poster: poster, iframes: iframes, voices: voices, seasons: seasons.sort() };
    });
  }

  function parseGenericPage(host, url) { return parseDlePage(host, url); }

  function parseTolokaList(html, host) {
    var out = [];
    var re = /<a\b[^>]*href="([^"]*viewtopic\.php\?t=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, m;
    while ((m = re.exec(html))) {
      var href = m[1], title = stripTags(m[2]);
      if (!title || out.some(function (i) { return i.url === href; })) continue;
      out.push({ id: href, url: host + href, title: title, original: '', year: null, poster: null, type: 'film' });
    }
    return out.slice(0, 30);
  }

  function parseTolokaPage(host, url) {
    return fetchText(url).then(function (html) {
      var title = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '');
      var magnet = (html.match(/href="(magnet:[^"]+)"/i) || [])[1] || null;
      var torrent = (html.match(/href="([^"]*download\.php\?id=\d+[^"]*)"/i) || [])[1] || null;
      return { title: title, iframes: [], voices: [], seasons: [], magnet: magnet, torrent: torrent };
    });
  }

  // ============================================================
  //  ПОШУК ПО ВСІХ ДЖЕРЕЛАХ
  // ============================================================
  function searchAll(query, year, type, sourceId) {
    var list = sourceId ? SOURCES.filter(function (s) { return s.id === sourceId; }) : SOURCES;
    return Promise.all(list.map(function (src) {
      var p = PARSERS[src.parser];
      if (!p) return Promise.resolve([]);
      return p.search(src.host, query).catch(function () { return []; })
        .then(function (items) { return items.map(function (i) { i.source = src.id; return i; }); });
    })).then(function (all) {
      var flat = [].concat.apply([], all);
      return Promise.all(flat.map(function (i) {
        return tmdbSearch(i.title, i.type, i.year).then(function (t) {
          if (t) {
            i.poster = i.poster || t.poster;
            i.original = i.original || t.original;
            i.year = i.year || t.year;
            i.overview = t.overview;
          }
          return i;
        });
      }));
    });
  }

  // ============================================================
  //  ТЕМА (як у UAFresh): стилізація Lampa
  // ============================================================
  function applyTheme() {
    if (document.getElementById('ut-theme')) return;
    var css = document.createElement('style');
    css.id = 'ut-theme';
    css.textContent = [
      '.ut-source-badge{display:inline-block;padding:2px 6px;border-radius:4px;',
      'background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;font-size:11px;font-weight:700;margin-left:6px;}',
      '.ut-toolbar{display:flex;gap:8px;padding:8px;align-items:center;flex-wrap:wrap;}',
      '.ut-chip{padding:4px 10px;border-radius:16px;background:#222;color:#fff;',
      'border:1px solid #444;cursor:pointer;font-size:13px;user-select:none;}',
      '.ut-chip.active{background:linear-gradient(90deg,#0057B7,#FFD700);color:#111;border-color:#FFD700;}',
      '.ut-select{background:#1a1a1a;color:#fff;border:1px solid #444;border-radius:6px;padding:4px 8px;}'
    ].join('');
    document.head.appendChild(css);
  }

  // ============================================================
  //  ІНТЕГРАЦІЯ З LAMPA
  // ============================================================
  function registerPlugin() {
    // Реєстрація логотипу у налаштуваннях
    if (window.Lampa && Lampa.SettingsApi) {
      Lampa.SettingsApi.addParam({
        component: 'plugin',
        param: { name: 'ukraineteatr_logo', type: 'static' },
        field: {
          name: PLUGIN_NAME,
          description: 'Джерело українських фільмів/серіалів',
          field: {
            render: function () {
              var div = document.createElement('div');
              div.innerHTML = LOGO_SVG;
              return div;
            }
          }
        }
      });
    }

    // Перехоплення відкриття картки (щоб додати кнопку "Джерела UkraineTeatr")
    if (window.Lampa && Lampa.Listener) {
      Lampa.Listener.follow('full', function (e) {
        if (e.type !== 'complite') return;
        var object = e.object && e.object.data;
        if (!object) return;
        addSourceButton(object);
      });
    }
  }

  function addSourceButton(movie) {
    var title = movie.title || movie.name;
    var year = movie.year || (movie.release_date || '').slice(0, 4);
    var type = movie.name ? 'serial' : 'film';

    // Відкриття фільтра/списку джерел
    var btn = document.createElement('div');
    btn.className = 'ut-open-btn';
    btn.textContent = '🎬 ' + PLUGIN_NAME;
    btn.style.cssText = 'padding:10px;margin:8px;background:linear-gradient(90deg,#0057B7,#FFD700);' +
      'color:#111;border-radius:8px;cursor:pointer;font-weight:700;text-align:center;';

    btn.onclick = function () {
      applyTheme();
      openSourcePicker(movie, title, year, type);
    };

    var container = document.querySelector('.full-start-new__buttons') ||
                    document.querySelector('.full-start__buttons') ||
                    document.querySelector('.full__body');
    if (container) container.appendChild(btn);
  }

  // ============================================================
  //  ФІЛЬТР ДЖЕРЕЛ / ОЗВУЧКИ / СЕЗОНУ
  // ============================================================
  function openSourcePicker(movie, title, year, type) {
    // 1) Вибір джерела
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:9999;' +
      'display:flex;align-items:center;justify-content:center;flex-direction:column;padding:20px;';

    var box = document.createElement('div');
    box.style.cssText = 'background:#141414;border-radius:12px;padding:16px;max-width:700px;' +
      'width:100%;color:#fff;max-height:80vh;overflow:auto;';
    box.innerHTML = '<h3 style="margin:0 0 12px;">' + LOGO_SVG +
      '<span style="vertical-align:middle;margin-left:8px;">' + PLUGIN_NAME + ' — ' + title + '</span></h3>';

    // Тулбар фільтрів
    var toolbar = document.createElement('div');
    toolbar.className = 'ut-toolbar';

    // Чипси джерел
    SOURCES.forEach(function (src) {
      var chip = document.createElement('div');
      chip.className = 'ut-chip' + (src.type === 'torrent' ? ' torrent' : '');
      chip.textContent = src.name;
      chip.dataset.sourceId = src.id;
      chip.onclick = function () {
        Array.from(toolbar.querySelectorAll('.ut-chip')).forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        loadResults(src, title, year, type, box, movie);
      };
      toolbar.appendChild(chip);
    });

    box.appendChild(toolbar);

    var results = document.createElement('div');
    results.id = 'ut-results';
    results.style.cssText = 'margin-top:12px;';
    box.appendChild(results);

    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
  }

  function loadResults(src, title, year, type, box, movie) {
    var results = box.querySelector('#ut-results');
    results.innerHTML = '<div style="padding:12px;">Завантаження…</div>';

    searchAll(title, year, type, src.id).then(function (items) {
      results.innerHTML = '';

      // Фільтр сезону (якщо серіал)
      var seasonBar = document.createElement('div');
      seasonBar.className = 'ut-toolbar';
      var seasons = [];
      items.forEach(function (i) { if (i.season) seasons.push(i.season); });
      seasons = Array.from(new Set(seasons)).sort();

      if (type === 'serial' && seasons.length) {
        var sel = document.createElement('select');
        sel.className = 'ut-select';
        sel.innerHTML = '<option value="">Усі сезони</option>' +
          seasons.map(function (s) { return '<option value="' + s + '">Сезон ' + s + '</option>'; }).join('');
        sel.onchange = function () {
          var v = sel.value;
          Array.from(results.querySelectorAll('.ut-item')).forEach(function (el) {
            el.style.display = (!v || el.dataset.season === v) ? '' : 'none';
          });
        };
        seasonBar.appendChild(sel);
      }

      // Фільтр типу (фільм/серіал)
      var typeSel = document.createElement('select');
      typeSel.className = 'ut-select';
      typeSel.innerHTML = '<option value="">Усі типи</option><option value="film">Фільм</option><option value="serial">Серіал</option>';
      typeSel.onchange = function () {
        var v = typeSel.value;
        Array.from(results.querySelectorAll('.ut-item')).forEach(function (el) {
          el.style.display = (!v || el.dataset.type === v) ? '' : 'none';
        });
      };
      seasonBar.appendChild(typeSel);

      results.appendChild(seasonBar);

      if (!items.length) {
        results.innerHTML += '<div style="padding:12px;color:#888;">Нічого не знайдено на ' + src.name + '</div>';
        return;
      }

      items.forEach(function (it) {
        var el = document.createElement('div');
        el.className = 'ut-item';
        el.dataset.season = it.season || '';
        el.dataset.type = it.type || '';
        el.style.cssText = 'display:flex;gap:12px;padding:10px;border-bottom:1px solid #222;cursor:pointer;';
        el.innerHTML =
          (it.poster ? '<img src="' + it.poster + '" style="width:60px;height:90px;object-fit:cover;border-radius:6px;">' : '<div style="width:60px;height:90px;background:#333;border-radius:6px;"></div>') +
          '<div style="flex:1;">' +
            '<div style="font-weight:700;">' + it.title + ' ' + (it.year ? '(' + it.year + ')' : '') +
              '<span class="ut-source-badge">' + src.name + '</span></div>' +
            (it.original ? '<div style="color:#888;font-size:12px;">' + it.original + '</div>' : '') +
            (it.overview ? '<div style="color:#aaa;font-size:12px;margin-top:4px;">
