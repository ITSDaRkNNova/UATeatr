(function () {
    'use strict';
    if (window.rezka_own_ready) return;
    window.rezka_own_ready = true;

    var P = 'HDRezka';
    var K = { domain: 'rezka_own_domain', login: 'rezka_own_login', pass: 'rezka_own_pass' };

    function st(k) { return String(Lampa.Storage.get(k, '') || '').trim(); }

    function base() {
        var d = st(K.domain) || 'https://rezka.fi';
        if (!/^https?:\/\//i.test(d)) d = 'https://' + d;
        return d.replace(/\/+$/, '');
    }

    // Запит через XHR з cookie (для входу в акаунт)
    function ajax(method, url, body, cb) {
        var x = new XMLHttpRequest();
        x.open(method, url, true);
        x.withCredentials = true;
        x.timeout = 15000;
        x.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
        if (body) x.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
        x.onload = function () {
            if (x.status >= 200 && x.status < 300) cb(null, x.responseText);
            else cb('HTTP ' + x.status);
        };
        x.onerror = function () { cb('Мережева помилка'); };
        x.ontimeout = function () { cb('Таймаут'); };
        x.send(body || null);
    }

    // Розшифровка посилання HDRezka ("#h" + base64 з "сміттям")
    function decodeTrash(data) {
        if (!data || data.charAt(0) !== '#') return data;
        var trash = ['$$!!@$$@^!@#$$@', '@@@@@!##!^^^', '####^!!##!@@', '^^^!@##!!##', '$$#!!@#!@##'];
        var x = data.substring(2);
        trash.forEach(function (t) {
            x = x.split('//_//' + btoa(encodeURIComponent(t).replace(/%([0-9A-F]{2})/g,
                function (m, p) { return String.fromCharCode(parseInt(p, 16)); }))).join('');
        });
        try {
            return decodeURIComponent(atob(x).split('').map(function (c) {
                return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            }).join(''));
        } catch (e) { return ''; }
    }

    // Плейлист виду "[1080p]url1 or url2,[720p]url3"
    function parsePlaylist(str) {
        var out = [];
        (str || '').split(',').forEach(function (part) {
            var m = part.match(/\[([^\]]+)\](.+)/);
            if (!m) return;
            var urls = m[2].split(' or ');
            out.push({ label: m[1].trim(), file: urls[urls.length - 1].trim() });
        });
        return out;
    }

    function login(cb) {
        var body = 'login_name=' + encodeURIComponent(st(K.login)) +
                   '&login_password=' + encodeURIComponent(st(K.pass)) +
                   '&login_not_save=0';
        ajax('POST', base() + '/ajax/login/?t=' + Date.now(), body, function (err, txt) {
            if (err) return cb(err);
            try {
                var j = JSON.parse(txt);
                cb(j.success ? null : (j.message || 'Невірний логін або пароль'));
            } catch (e) { cb('Невірна відповідь сайту'); }
        });
    }

    function search(title, cb) {
        ajax('GET', base() + '/engine/ajax/search.php?q=' + encodeURIComponent(title), null, function (err, html) {
            if (err) return cb(err);
            var doc = new DOMParser().parseFromString(html, 'text/html');
            var a = doc.querySelector('a[href]');
            cb(null, a ? a.getAttribute('href') : null);
        });
    }

    function fetchFilm(url, cb) {
        ajax('GET', url, null, function (err, html) {
            if (err) return cb(err);
            var m = html.match(/initCDN(Series|Movies)Events\(\s*(\d+)\s*,\s*(\d+)/);
            if (!m) return cb('Не вдалося розібрати сторінку фільму');

            var doc = new DOMParser().parseFromString(html, 'text/html');
            var info = {
                id: m[2], isSeries: m[1] === 'Series', defVoice: m[3],
                voices: [], seasons: [], episodes: []
            };
            doc.querySelectorAll('.b-translator__item').forEach(function (li) {
                info.voices.push({
                    name: li.getAttribute('title') || li.textContent.trim(),
                    id: li.getAttribute('data-translator_id') || m[3]
                });
            });
            if (!info.voices.length) info.voices.push({ name: 'Оригінал', id: m[3] });

            doc.querySelectorAll('.b-simple_season__item').forEach(function (li) {
                info.seasons.push({ name: li.textContent.trim(), id: li.getAttribute('data-tab_id') });
            });
            doc.querySelectorAll('.b-simple_episode__item').forEach(function (li) {
                info.episodes.push({
                    name: li.textContent.trim(),
                    season: li.getAttribute('data-season_id'),
                    ep: li.getAttribute('data-episode_id')
                });
            });
            cb(null, info);
        });
    }

    function stream(info, voiceId, season, ep, cb) {
        var body = 'id=' + info.id + '&translator_id=' + voiceId + '&favs=';
        if (info.isSeries) body += '&season=' + season + '&episode=' + ep + '&action=get_stream';
        else body += '&is_camrip=0&is_ads=0&is_director=0&action=get_movie';

        ajax('POST', base() + '/ajax/get_cdn_series/?t=' + Date.now(), body, function (err, txt) {
            if (err) return cb(err);
            var j;
            try { j = JSON.parse(txt); } catch (e) { return cb('Невірна відповідь'); }
            if (!j.success) return cb(j.message || 'Сервер відмовив');
            var list = parsePlaylist(decodeTrash(j.url));
            if (!list.length) return cb('Порожній плейлист');
            cb(null, list[list.length - 1].file); // найвища якість — останній
        });
    }

    // Компонент: озвучки, сезони, серії
    function component(object) {
        var self = this;
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var files = new Lampa.Explorer(object);
        var html = $('<div></div>');
        var info = null, vi = 0, si = 0;

        this.create = function () {
            files.appendFiles(scroll.render());
            return files.render();
        };

        this.initialize = function () {
            self.activity.loader(true);
            var m = object.movie || {};
            search(m.title || m.name || '', function (err, href) {
                if (err || !href) return fail(err || 'Нічого не знайдено');
                fetchFilm(href, function (err2, data) {
                    if (err2) return fail(err2);
                    info = data;
                    draw();
                    self.activity.loader(false);
                    self.activity.toggle();
                });
            });

            function fail(msg) {
                self.activity.loader(false);
                html.empty().append(new Lampa.Empty({ text: String(msg) }).render());
                scroll.append(html);
                self.activity.toggle();
            }
        };

        function item(title, fn) {
            var el = $('<div class="online selector"><div class="online__title">' +
                Lampa.Utils.escape(title) + '</div></div>');
            el.on('hover:enter', fn);
            html.append(el);
        }

        function draw() {
            html.empty();
            if (!info) return;

            info.voices.forEach(function (v, i) {
                item('Озвучка: ' + v.name, function () { vi = i; draw(); });
            });

            var seasonId = null;
            if (info.isSeries) {
                info.seasons.forEach(function (s, i) {
                    item(s.name, function () { si = i; draw(); });
                });
                var cur = info.seasons[si];
                seasonId = cur ? cur.id : null;
                info.episodes
                    .filter(function (e) { return String(e.season) === String(seasonId); })
                    .forEach(function (e) {
                        item(e.name, function () { play(seasonId, e.ep); });
                    });
            } else {
                item('Дивитися фільм', function () { play(null, 0); });
            }

            scroll.append(html);
            Lampa.Controller.enable('content');
        }

        function play(season, ep) {
            var voice = info.voices[vi] || info.voices[0];
            Lampa.Modal.open({ title: P, html: $('<div style="padding:1em">Отримую посилання…</div>'), size: 'small' });
            stream(info, voice.id, season, ep, function (err, url) {
                Lampa.Modal.close();
                if (err) return Lampa.Noty.show(P + ': ' + err);
                Lampa.Player.play({
                    url: url,
                    title: (object.movie && (object.movie.title || object.movie.name)) || ''
                });
            });
        }

        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () {
                    Lampa.Controller.collectionSet(scroll.render(), files.render());
                    Lampa.Controller.collectionFocus(false, scroll.render());
                },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('content');
        };
        this.pause = function () {};
        this.stop = function () {};
        this.render = function () { return files.render(); };
        this.destroy = function () { scroll.destroy(); files.destroy(); html.remove(); };
    }

    function register() {
        Lampa.Component.add('rezka_own', component);

        Lampa.SettingsApi.addComponent({ component: 'rezka_own', name: P });

        Lampa.SettingsApi.addParam({
            component: 'rezka_own',
            param: { name: K.domain, type: 'input', default: 'https://rezka.fi' },
            field: { name: 'Адреса сайту', description: 'Без шляхів, наприклад https://rezka.fi' }
        });
        Lampa.SettingsApi.addParam({
            component: 'rezka_own',
            param: { name: K.login, type: 'input', default: '' },
            field: { name: 'Логін / E-mail', description: 'Для серіалів часто потрібен вхід' }
        });
        Lampa.SettingsApi.addParam({
            component: 'rezka_own',
            param: { name: K.pass, type: 'input', default: '' },
            field: { name: 'Пароль', description: 'Зберігається лише на пристрої' }
        });
        Lampa.SettingsApi.addParam({
            component: 'rezka_own',
            param: { name: 'rezka_own_check', type: 'trigger' },
            field: { name: 'Перевірити вхід', description: 'Натисни, щоб увійти в акаунт' },
            onChange: function () {
                login(function (err) {
                    Lampa.Noty.show(err ? P + ': ' + err : P + ': вхід успішний');
                });
            }
        });

        Lampa.Listener.follow('full', function (e) {
            if (e.type !== 'complite') return;
            var root = e.object.activity.render();
            var box = root.find('.full-start__buttons, .full-start-new__buttons');
            if (!box.length || root.find('.view--rezka_own').length) return;

            var btn = $('<div class="full-start__button selector view--rezka_own"><span>' + P + '</span></div>');
            btn.on('hover:enter', function () {
                Lampa.Activity.push({
                    url: '',
                    title: P + ' - ' + (e.data.movie.title || e.data.movie.name || ''),
                    component: 'rezka_own',
                    movie: e.data.movie,
                    page: 1
                });
            });
            box.prepend(btn);
        });
    }

    function boot() {
        if (typeof Lampa === 'undefined') return setTimeout(boot, 200);
        if (window.appready) register();
        else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') register(); });
    }
    boot();
})();
