// MineSlay — логика главной страницы
(function () {
  "use strict";
  var S = null; // состояние с сервера
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function plural(n, a, b, c) { var m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  // если соединение с сервером оборвалось (домашний интернет сервера), повторяем запрос до 3 раз с паузой
  function api(method, url, body, tries) {
    tries = tries || 0;
    var opt = { method: method, credentials: "same-origin", headers: {} };
    if (method !== "GET") { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body === undefined ? {} : body); }
    var ctl = window.AbortController ? new AbortController() : null, tm = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : 0;
    if (ctl) opt.signal = ctl.signal;
    return fetch(url, opt).then(function (r) {
      clearTimeout(tm);
      if (r.status === 502 || r.status === 503 || r.status === 504) throw new Error("gateway");
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
    }).catch(function () {
      clearTimeout(tm);
      if (tries < 3) return new Promise(function (ok) { setTimeout(ok, 1200 * (tries + 1)); }).then(function () { return api(method, url, body, tries + 1); });
      return { ok: false, status: 0, data: { error: "Нет связи с сервером. Попробуй ещё раз через минуту." } };
    });
  }

  // ---------- тост ----------
  var toastT;
  function toast(text, bad) {
    var t = $("#toast");
    t.textContent = text; t.classList.toggle("bad", !!bad); t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 3000);
  }

  // ---------- модальное окно ----------
  var modal = $("#modal"), dialog = $(".dialog", modal), mBody = $("#mBody"), lastFocus = null;
  function openModal(html, size) {
    if (modal.hidden) lastFocus = document.activeElement;
    mBody.innerHTML = html;
    dialog.className = "dialog px" + (size ? " " + size : "");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    dialog.scrollTop = 0;
    ($("[autofocus]", mBody) || dialog).focus();
    return mBody;
  }
  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    mBody.innerHTML = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  modal.addEventListener("click", function (e) { if (e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", function (e) {
    if (modal.hidden) return;
    if (e.key === "Escape") { closeModal(); return; }
    if (e.key === "Tab") { // фокус не уходит из окна
      var f = $$('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])', dialog).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  var H2 = function (t) { return '<h2 id="mTitle" class="m-title">' + t + "</h2>"; };

  // ---------- фигурки номинантов ----------
  // Своё фото номинанта, иначе — рендер по умолчанию (скин Макса). Скин 64×64 рисуется, остальное — картинкой
  // пиксельная скрепка — ссылка номинанта на любую соцсеть (YouTube, TikTok, Twitch, Telegram…)
  var YT_PX = '<svg class="yt-px" viewBox="1 1 7 14" width="14" height="28" shape-rendering="crispEdges" aria-hidden="true"><path fill="#e4ecef" d="M2 1h1v1h-1zM3 1h1v1h-1zM4 1h1v1h-1zM1 2h1v1h-1zM5 2h1v1h-1zM1 3h1v1h-1zM5 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM5 4h1v1h-1zM7 4h1v1h-1zM1 5h1v1h-1zM3 5h1v1h-1zM5 5h1v1h-1zM7 5h1v1h-1zM1 6h1v1h-1zM3 6h1v1h-1zM5 6h1v1h-1zM7 6h1v1h-1zM1 7h1v1h-1zM3 7h1v1h-1zM5 7h1v1h-1zM7 7h1v1h-1zM1 8h1v1h-1zM3 8h1v1h-1zM5 8h1v1h-1zM7 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM5 9h1v1h-1zM7 9h1v1h-1zM1 10h1v1h-1zM3 10h1v1h-1zM5 10h1v1h-1zM7 10h1v1h-1zM1 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM7 11h1v1h-1zM1 12h1v1h-1zM4 12h1v1h-1zM7 12h1v1h-1zM1 13h1v1h-1zM7 13h1v1h-1zM2 14h1v1h-1zM3 14h1v1h-1zM4 14h1v1h-1zM5 14h1v1h-1zM6 14h1v1h-1z"/></svg>';
  function linkTitle(u) {
    var h = ""; try { h = new URL(u).hostname.replace(/^www\./, ""); } catch (e) {}
    var k = { "youtube.com": "YouTube", "youtu.be": "YouTube", "tiktok.com": "TikTok", "twitch.tv": "Twitch", "t.me": "Telegram", "vk.com": "VK", "discord.gg": "Discord", "discord.com": "Discord" };
    for (var d in k) if (h === d || h.slice(-d.length - 1) === "." + d) return k[d];
    return h || "Ссылка";
  }
  function figRank(x) { return !x.img ? 2 : x.imgType === "logo" ? 1 : 0; }
  function sortFigs(list) {
    return list.map(function (x, i) { return { x: x, i: i }; })
      .sort(function (a, b) { return figRank(a.x) - figRank(b.x) || a.i - b.i; }).map(function (o) { return o.x; });
  }
  function figOf(n) { return n && n.img ? { img: n.img, imgType: n.imgType } : S.defaultFig; }
  function figure(n, scale, mode, flip) {
    var f = figOf(n), h = (mode === "bust" ? 16 : 32) * scale, tr = flip ? ";transform:scaleX(-1)" : "";
    // логотип сервера — квадратная картинка поменьше, без отражения
    if (f.imgType === "logo") return '<img class="fig logo" src="' + esc(f.img) + '" alt="" loading="lazy" draggable="false" style="height:' + Math.round(h * 0.62) + 'px;width:' + Math.round(h * 0.62) + 'px">';
    if (f.imgType === "wide") return '<img class="fig wide" src="' + esc(f.img) + '" alt="" loading="lazy" draggable="false" style="width:' + Math.round(h * 1.45) + 'px">';
    if (f.imgType !== "skin") return '<img class="fig portrait" src="' + esc(f.img) + '" alt="" loading="lazy" draggable="false" style="height:' + h + "px" + tr + '">';
    return '<canvas class="fig" data-skin="' + esc(f.img) + '" data-scale="' + scale + '" data-mode="' + (mode || "full") +
      '" style="width:' + (mode === "full" || !mode ? 22 : 16) * scale + "px;height:" + h + "px" + tr + '"></canvas>';
  }
  document.addEventListener("load", function (e) {
    var im = e.target;
    if (im.tagName === "IMG" && im.classList.contains("portrait") && im.naturalWidth > im.naturalHeight * 1.25) {
      im.classList.remove("portrait"); im.classList.add("wide"); var h = parseFloat(im.style.height) || 128; im.style.height = ""; im.style.width = Math.round(h * 1.45) + "px";
    }
  }, true);
  function paint(root) {
    $$("canvas[data-skin]", root).forEach(function (c) {
      Skin.draw(c, c.getAttribute("data-skin"), Number(c.getAttribute("data-scale")) * 2, c.getAttribute("data-mode"));
    });
  }

  // ---------- данные ----------
  function allNoms() { var a = []; S.groups.forEach(function (g) { a = a.concat(g.nominations); }); return a; }
  function findNom(id) { return allNoms().filter(function (n) { return n.id === id; })[0]; }
  function loggedIn() { return S.me && !S.me.noUser; }
  function avatar(name) { return esc((name || "?").trim().charAt(0).toUpperCase()); }
  function pickName(n) { var r = ""; n.nominees.forEach(function (x) { if (x.id === S.myVotes[n.id]) r = x.name; }); return r; }

  var ICON = {
    tg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.9 4.3 18.6 20c-.2 1.1-.9 1.4-1.8.9l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1 9.3-8.4c.4-.4-.1-.6-.6-.2L6 13.5 1 12c-1.1-.3-1.1-1.1.2-1.6L20.4 3c.9-.3 1.7.2 1.5 1.3z"/></svg>',
    vk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.8 18.5C5.6 18.5 1.5 13.6 1.3 5.5h3.6c.1 6 2.8 8.5 4.9 9V5.5h3.4v5.1c2.1-.2 4.2-2.6 5-5.1h3.4c-.6 3.1-2.9 5.5-4.6 6.5 1.7.8 4.3 2.8 5.3 6.5h-3.7c-.8-2.5-2.8-4.4-5.4-4.7v4.7h-.4z"/></svg>',
    yt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2C.5 9.1.5 12 .5 12s0 2.9.5 4.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-4.8.5-4.8s0-2.9-.5-4.8zM9.7 15.3V8.7l5.8 3.3-5.8 3.3z"/></svg>'
  };
  function socials() {
    var L = S.links, h = "";
    if (L.tg) h += '<a href="' + esc(L.tg) + '" target="_blank" rel="noopener" aria-label="Telegram">' + ICON.tg + "</a>";
    if (L.vk) h += '<a href="' + esc(L.vk) + '" target="_blank" rel="noopener" aria-label="ВКонтакте">' + ICON.vk + "</a>";
    if (L.yt) h += '<a href="' + esc(L.yt) + '" target="_blank" rel="noopener" aria-label="YouTube">' + ICON.yt + "</a>";
    return h;
  }

  // ---------- шапка ----------
  function renderAcc() {
    var h = "";
    if (S.me && S.me.admin) h += '<a class="btn btn-sm btn-gold" href="/admin">Админка</a>';
    if (loggedIn()) h += '<button class="who" type="button" id="accBtn" title="Аккаунт: ' + esc(S.me.name) + '"><b>' + esc(S.me.name) + '</b></button><button class="btn btn-sm" type="button" id="logout">Выйти</button>';
    else h += '<button class="btn btn-sm btn-main" type="button" id="loginBtn">Войти</button>';
    $("#acc").innerHTML = h;
    var tgh = $("#tgHdr"); if (tgh) { tgh.hidden = !S.links.tg; if (S.links.tg) tgh.href = S.links.tg; } // Telegram-канал премии рядом с «Войти»
    $("#socFoot").innerHTML = socials();
  }

  // ---------- первый экран ----------
  var MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function renderHero() {
    var d = S.event.at ? new Date(S.event.at) : null, hd = $("#heroDate");
    hd.hidden = !d;
    // дата и время всегда по Москве, где бы ни был зритель
    if (d) {
      var msk = new Date(d.getTime() + 3 * 36e5), p2 = function (n) { return (n < 10 ? "0" : "") + n; };
      hd.textContent = msk.getUTCDate() + " " + MONTHS[msk.getUTCMonth()] + " " + msk.getUTCFullYear() + " · " +
        p2(msk.getUTCHours()) + ":" + p2(msk.getUTCMinutes()) + ":" + p2(msk.getUTCSeconds()) + " МСК";
    }
    $("#heroStrip").innerHTML = partners(true);
    $("#footPartners").innerHTML = partners(false);
    renderTicker();
  }

  // Фон под главным экраном (лес → шахта → пещера): начинается сразу после видео; снег и искры двигаются, только когда зона на экране
  (function () {
    var st = $("#strata"), hero = $(".hero");
    if (!st || !hero) return;
    function place() { st.style.top = hero.offsetHeight + "px"; }
    place(); window.addEventListener("resize", place); window.addEventListener("load", place);
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("live", e.isIntersecting); }); }, { rootMargin: "200px 0px" });
      $$(".zone", st).forEach(function (b) { io.observe(b); });
    } else $$(".zone", st).forEach(function (b) { b.classList.add("live"); });
  })();

  // Бегущая строка под шапкой: баннеры партнёров плывут справа налево по кругу (наведение — пауза)
  function renderTicker() {
    // все спонсоры по порядку из админки: у кого есть баннер — баннер, у остальных — плашка «логотип + название» в том же стиле
    var list = S.sponsors, tk = $("#ticker"), tr = $("#tkTrack");
    tk.hidden = !list.length; $("#hdr").classList.toggle("has-tk", !!list.length);
    if (!list.length) return;
    var one = list.map(function (s) {
      if (s.banner) return '<a class="hb" ' + spLink(s) + ' title="' + esc(s.name) + '"><img src="' + esc(s.banner) + '" alt="' + esc(s.name) + '"></a>';
      return '<a class="hb hb-gen" ' + spLink(s) + ' title="' + esc(s.name) + '">' + (s.img ? '<img src="' + esc(s.img) + '" alt="">' : "") + "<span>" + esc(s.name) + "</span></a>";
    }).join("");
    // повторяем набор, пока он не станет шире экрана, и удваиваем — тогда сдвиг на половину даёт бесшовный круг
    var reps = Math.max(1, Math.ceil(window.innerWidth / (list.length * 180)) + 1), half = "";
    for (var i = 0; i < reps; i++) half += one;
    tr.innerHTML = '<div class="tk-half">' + half + '</div><div class="tk-half" aria-hidden="true">' + half + "</div>";
    requestAnimationFrame(function () {
      var w = tr.firstChild.offsetWidth || 1000;
      tr.style.animationDuration = Math.round(w / 25) + "s"; // ~25 пикселей в секунду — успеваешь рассмотреть
    });
  }

  var tkW = window.innerWidth;
  window.addEventListener("resize", function () { if (Math.abs(window.innerWidth - tkW) > 200 && S.sponsors) { tkW = window.innerWidth; renderTicker(); } });

  // Логотипы партнёров как у SLAY: картинка, если загружена, иначе пиксельная плашка с названием
  function partners(withCap) {
    var list = S.sponsors.slice(0, 8); // все партнёры по порядку из админки
    if (!list.length) return "";
    return (withCap ? '<small class="p-cap">Партнёры премии</small>' : "") + '<div class="p-row">' + list.map(function (s) {
      return '<a class="p-logo' + (s.img ? " has-img" : "") + '" ' + spLink(s) + ' title="' + esc(s.name) + '">' +
        (s.img ? '<img src="' + esc(s.img) + '" alt=""><em>' + esc(s.name) + "</em>" : "<span>" + esc(s.name) + "</span>") + "</a>";
    }).join("") + "</div>";
  }

  // ---------- о премии ----------
  var aboutI = 0;
  function renderAbout() {
    var sl = S.about || [], box = $("#aboutBox");
    $("#about").hidden = !sl.length;
    if (!sl.length) return;
    aboutI = Math.min(aboutI, sl.length - 1);
    var s = sl[aboutI];
    box.innerHTML =
      '<button class="arr" type="button" data-about="-1" aria-label="Назад">' + arrowSVG(true) + "</button>" +
      '<div class="about-slide px" aria-live="polite"><span class="num">' + pad(aboutI + 1) + "</span><h3>" + esc(s.title) + "</h3><p>" + esc(s.text) + "</p></div>" +
      '<button class="arr" type="button" data-about="1" aria-label="Вперёд">' + arrowSVG(false) + "</button>" +
      '<div class="dots">' + sl.map(function (x, i) { return '<button type="button" data-dot="' + i + '" aria-label="Слайд ' + (i + 1) + '"' + (i === aboutI ? ' aria-current="true"' : "") + "></button>"; }).join("") + "</div>";
  }
  function arrowSVG(left) {
    return '<svg viewBox="0 0 8 8" width="28" height="28" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="' +
      (left ? "M5 0h2v1H6v1H5v1H4v2h1v1h1v1h1v1H5V7H4V6H3V5H2V3h1V2h1V1h1z" : "M1 0h2v1h1v1h1v1h1v2H5v1H4v1H3v1H1V7h1V6h1V5h1V3H3V2H2V1H1z") + '"/></svg>';
  }

  // ---------- номинации ----------
  var STAGE = { 2: [4, 5, 6, 5, 4], 3: [3, 4, 3], 4: [2, 3, 2] };
  function lineup(n, cols) {
    var scales = STAGE[cols] || STAGE[3], show = sortFigs(n.nominees).slice(0, scales.length), figs = "";
    var order = scales.length === 5 ? [3, 1, 0, 2, 4] : [1, 0, 2];
    order.forEach(function (idx, pos) { if (show[idx]) figs += figure(show[idx], scales[pos], "full", pos < order.length / 2 - .5); });
    return figs;
  }
  function card(n, cols) {
    var mine = S.myVotes[n.id], pn = pickName(n), big = cols <= 2, award = /[\/.]/.test(n.icon || "");
    var art;
    if (award) art = '<div class="art aw' + (big ? " aw-big" : "") + '"><span class="glow"></span>' + iconSVG(n.icon, big ? 300 : 200) + "</div>";
    else if (big) art = '<div class="stage">' + (lineup(n, 2) || "") + '<div class="badge">' + iconSVG(n.icon, 64) + "</div></div>";
    else art = '<div class="art"><span class="glow"></span>' + iconSVG(n.icon, 112) + "</div>";
    return '<article class="nc' + (big ? " big" : "") + (mine ? " voted" : "") + '">' + art +
      "<h3>" + esc(n.title) + "</h3>" +
      '<p class="st">' + (pn ? "Твой выбор: <b>" + esc(pn) + "</b>" : "Сделай выбор") + "</p>" +
      '<button class="btn ' + (mine ? "" : "btn-gold") + '" type="button" data-nom="' + n.id + '">' + (mine ? "Изменить голос" : "Проголосовать") + "</button></article>";
  }
  // Ссылка на файл (.exe и т.п.) — это «Скачать», а не «Подписаться»
  function isDl(u) { return /\.(exe|msi|dmg|zip|apk)(\?|#|$)/i.test(u || ""); }
  function spCta(s) { return isDl(s.url) || /github\.com\/[^/]+\/[^/]+\/releases/.test(s.url || "") ? "Скачать" : /discord\.(gg|com)/.test(s.url || "") ? "Зайти" : "Подписаться"; }
  function spLink(s) { return 'href="' + esc(s.url || "#") + '"' + (isDl(s.url) ? " download" : ' target="_blank" rel="noopener"'); }
  function spAv(s) { return s.img ? '<span class="av img"><img src="' + esc(s.img) + '" alt=""></span>' : '<span class="av">' + avatar(s.name) + "</span>"; }
  function banner(s) {
    return '<a class="banner px" ' + spLink(s) + '><small>Реклама</small>' +
      spAv(s) + '<span><b>' + esc(s.name) + '</b><span>' + esc(s.descr) + "</span></span>" +
      '<span class="btn btn-gold">' + spCta(s) + "</span></a>";
  }
  function renderGroups() {
    var html = "", grids = S.groups.filter(function (g) { return g.layout !== "carousel"; });
    grids.forEach(function (g, gi) {
      var cols = Math.min(4, Math.max(1, g.cols || 3));
      html += '<section class="group g' + cols + '" aria-labelledby="g' + g.id + '"><h3 class="group-h" id="g' + g.id + '">' + esc(g.title) + "</h3>" +
        '<div class="grid" style="--cols:' + cols + '">' + g.nominations.map(function (n) { return card(n, cols); }).join("") + "</div></section>";
    });
    $("#groups").innerHTML = html || '<p class="loading">Номинации скоро появятся.</p>';
    paint($("#groups"));
    renderCarousel();
  }

  // ---------- карусель «Больше номинаций» ----------
  var carI = 0;
  function carList() {
    var a = []; S.groups.forEach(function (g) { if (g.layout === "carousel") a = a.concat(g.nominations); }); return a;
  }
  function renderCarousel() {
    var list = carList(), box = $("#car");
    $("#more").hidden = !list.length;
    if (!list.length) return;
    carI = (carI + list.length) % list.length;
    var L = list.length, n = list[carI], p = list[(carI + L - 1) % L], nx = list[(carI + 1) % L];
    var mine = S.myVotes[n.id], pn = pickName(n);
    box.innerHTML =
      '<button class="side" type="button" data-car="-1" aria-label="Предыдущая: ' + esc(p.title) + '">' + iconSVG(p.icon, 96) + "</button>" +
      '<article class="nc car-main' + (mine ? " voted" : "") + '" aria-live="polite"><div class="art"><span class="glow"></span>' + iconSVG(n.icon, 150) + "</div>" +
      "<h3>" + esc(n.title) + '</h3><p class="st">' + (pn ? "Твой выбор: <b>" + esc(pn) + "</b>" : "Сделай выбор") + "</p>" +
      '<button class="btn ' + (mine ? "" : "btn-gold") + '" type="button" data-nom="' + n.id + '">' + (mine ? "Изменить голос" : "Проголосовать") + "</button></article>" +
      '<button class="side" type="button" data-car="1" aria-label="Следующая: ' + esc(nx.title) + '">' + iconSVG(nx.icon, 96) + "</button>" +
      '<div class="car-nav"><button class="arr" type="button" data-car="-1" aria-label="Назад">' + arrowSVG(true) + "</button>" +
      '<span class="cnt"><b>' + pad(carI + 1) + "</b> / " + pad(L) + "</span>" +
      '<button class="arr" type="button" data-car="1" aria-label="Вперёд">' + arrowSVG(false) + "</button></div>";
  }
  (function swipe() {
    var box = $("#car"), x0 = null;
    box.addEventListener("pointerdown", function (e) { x0 = e.clientX; });
    box.addEventListener("pointerup", function (e) {
      if (x0 === null) return; var dx = e.clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) { carI += dx < 0 ? 1 : -1; renderCarousel(); }
    });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { carI--; renderCarousel(); }
      if (e.key === "ArrowRight") { carI++; renderCarousel(); }
    });
  })();

  // ---------- розыгрыш ----------
  // ---------- реклама Kadro: зашита в код сайта, из админки не меняется ----------
  var KADRO = {
    site: "https://github.com/honeyjostar/kadro/releases/latest", tg: "https://t.me/kadroOffical",
    qr: "/promo/kadro-qr.webp", logo: "/sponsors/kadro-logo.webp",
    slogan: "Все блогеры этой номинации монтируют в Kadro", sub: "Бесплатный видеоредактор — без подписок и VPN"
  };
  function kdLinks(where) {
    return '<div class="kd-btns"><a class="btn btn-sm btn-main" href="' + KADRO.site + '" target="_blank" rel="noopener" data-kdc="' + where + '">⬇ Скачать Kadro</a>' +
      '<a class="btn btn-sm kd-tg" href="' + KADRO.tg + '" target="_blank" rel="noopener" data-kdc="' + where + '-tg">ТГК Kadro</a></div>';
  }
  function kdQr(where, cls) {
    return '<a class="kd-qr ' + (cls || "") + '" href="' + KADRO.tg + '" target="_blank" rel="noopener" data-kdc="' + where + '-qr" title="ТГК Kadro — сканируй или нажми">' +
      '<img src="' + KADRO.qr + '" alt="QR-код Telegram-канала Kadro" loading="lazy" draggable="false"></a>';
  }
  function kdStrip(where, title, sub) {
    return '<div class="kd-strip">' + kdQr(where) + '<div class="kd-txt"><span class="kd-tag">Kadro</span><b>' + esc(title || KADRO.slogan) + "</b><small>" + esc(sub || KADRO.sub) + "</small>" + kdLinks(where) + "</div></div>";
  }
  // «Скачать Kadro»: страница релиза открывается в новой вкладке, а установщик сразу начинает скачиваться
  var KADRO_DL = "https://github.com/honeyjostar/kadro/releases/latest/download/Kadro-Web-Setup.exe";
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href*="github.com/honeyjostar/kadro/releases"]');
    if (!a || e.defaultPrevented || e.button) return;
    setTimeout(function () { location.href = KADRO_DL; }, 250); // файл отдаётся как загрузка — сайт остаётся на месте
    if (!a.hasAttribute("data-kdc")) try { navigator.sendBeacon("/api/promo", new Blob([JSON.stringify({ where: "sponsor" })], { type: "application/json" })); } catch (er) {}
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-kdc]"); if (!a) return;
    try { navigator.sendBeacon("/api/promo", new Blob([JSON.stringify({ where: a.getAttribute("data-kdc") })], { type: "application/json" })); } catch (er) {}
  }, true);
  // всплывашка — один раз за визит, через 35 секунд (выключена: KADRO_POPUP = true, чтобы вернуть)
  var KADRO_POPUP = false;
  if (KADRO_POPUP) setTimeout(function () {
    try { if (sessionStorage.getItem("ms-kd")) return; sessionStorage.setItem("ms-kd", "1"); } catch (e) {}
    if (!modal.hidden) { try { sessionStorage.removeItem("ms-kd"); } catch (e) {} return; } // открыто окно — покажем в следующий раз
    var el = document.createElement("div"); el.className = "kd-pop"; el.setAttribute("role", "complementary");
    el.innerHTML = '<button class="kd-x" type="button" aria-label="Закрыть">×</button><img class="kd-logo" src="' + KADRO.logo + '" alt="">' +
      '<div><b>' + esc(KADRO.slogan) + "</b><small>" + esc(KADRO.sub) + "</small>" + kdLinks("popup") + "</div>";
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("on"); });
    var bye = function () { el.classList.remove("on"); setTimeout(function () { el.remove(); }, 400); };
    el.querySelector(".kd-x").addEventListener("click", bye);
    setTimeout(bye, 20000);
  }, 35000);

  // условия розыгрыша, выполненные до входа, — помним в браузере и отправляем после входа
  function gwPending() { try { return JSON.parse(localStorage.getItem("ms-gw") || "[]"); } catch (e) { return []; } }
  function gwSavePending(a) { try { localStorage.setItem("ms-gw", JSON.stringify(a)); } catch (e) {} }
  function renderGiveaway() {
    var g = S.giveaway, sec = $("#giveaway");
    sec.hidden = !g;
    if (!g) return;
    var pend = gwPending(), tasks = g.tasks || [];
    tasks.forEach(function (t) { if (pend.indexOf(t.id) >= 0) t.done = true; });
    var allDone = tasks.every(function (t) { return t.done; });
    var list = tasks.length && !g.winner && !g.joined ? '<ol class="gw-tasks">' + tasks.map(function (t) {
      var verb = spCta(t) === "Скачать" ? "Скачай" : spCta(t) === "Зайти" ? "Зайди на" : "Подпишись на";
      var ch = !t.done && gwCheck[t.id];
      return '<li class="' + (t.done ? "done" : "") + '">' + (t.img ? '<img src="' + esc(t.img) + '" alt="">' : "") +
        "<span>" + verb + " <b>" + esc(t.name) + "</b></span>" +
        '<a class="btn btn-sm' + (t.done ? "" : ch ? " gw-checking" : " btn-main") + '" ' + spLink(t) + ' data-gwt="' + t.id + '">' +
        (t.done ? "✓ Готово" : ch ? '<i class="gw-spin" aria-hidden="true"></i>Проверяем' : spCta(t)) + "</a></li>";
    }).join("") + "</ol>" : "";
    var tgSaved = ""; try { tgSaved = localStorage.getItem("ms-gw-tg") || ""; } catch (e) {}
    var btn = g.winner ? '<p class="gw-win">Победитель: <b>' + esc(g.winner) + "</b></p>"
      : (g.joined ? '<p class="gw-ok">✓ Ты участвуешь. Удачи!</p>' :
        (allDone ? '<label class="gw-tg"><span>Твой ник в Telegram — по нему проверим подписки, если выиграешь</span><input id="gwTg" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="40" placeholder="@nick" value="' + esc(tgSaved) + '"></label>' : "") +
        '<button class="btn btn-gold btn-xl" type="button" id="gwJoin"' + (allDone ? "" : ' disabled title="Сначала выполни условия"') + ">" +
        (allDone ? (loggedIn() ? "Участвовать" : "Войти и участвовать") : "Выполни условия выше") + "</button>");
    $("#gwBox").innerHTML = '<div class="gw-art" aria-hidden="true">' + iconSVG("trophy", 120) + '</div><div class="gw-txt"><h2>' + esc(g.title) + "</h2>" +
      (g.prize ? '<p class="gw-prize">' + esc(g.prize) + "</p>" : "") + "<p>" + esc(g.text) + "</p>" + list + btn + "</div>";
  }
  // Переход по ссылке условия. Засчитываем не сразу: человек должен реально уйти в Telegram/YouTube
  // (вкладка сайта скрыта хотя бы GW_AWAY мс), и пройти GW_WAIT мс с нажатия. Вернулся сразу — не засчитано.
  var GW_WAIT = 15000, GW_AWAY = 4000, gwCheck = {}, gwTimer = 0;
  function gwAway(ch) { return ch.away + (ch.hid ? Date.now() - ch.hid : 0); }
  function gwDone(id) {
    if (loggedIn()) api("POST", "/api/giveaway/task", { sponsorId: id });
    else { var p = gwPending(); if (p.indexOf(id) < 0) p.push(id); gwSavePending(p); }
    (S.giveaway.tasks || []).forEach(function (t) { if (t.id === id) t.done = true; });
  }
  function gwTick() {
    var ids = Object.keys(gwCheck);
    if (!ids.length) { clearInterval(gwTimer); gwTimer = 0; return; }
    if (document.hidden) return; // считаем, когда человек вернулся на сайт
    ids.forEach(function (k) {
      var ch = gwCheck[k];
      if (Date.now() - ch.t < GW_WAIT) return;
      delete gwCheck[k];
      if (gwAway(ch) >= GW_AWAY) gwDone(Number(k));
      else toast("Не засчитано: открой канал, подпишись и вернись сюда", true);
    });
    renderGiveaway();
  }
  var gwLast = 0; // уход с сайта засчитываем только последнему нажатому условию — «нажал все три и ушёл один раз» не пройдёт
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { var ch = gwCheck[gwLast]; if (ch && !ch.hid) ch.hid = Date.now(); return; }
    Object.keys(gwCheck).forEach(function (k) { var c = gwCheck[k]; if (c.hid) { c.away += Date.now() - c.hid; c.hid = 0; } });
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-gwt]"); if (!a || !S || !S.giveaway) return;
    var id = Number(a.getAttribute("data-gwt"));
    if ((S.giveaway.tasks || []).some(function (t) { return t.id === id && t.done; })) return;
    if (!gwCheck[id]) gwCheck[id] = { t: Date.now(), away: 0, hid: 0 };
    gwLast = id;
    if (!gwTimer) gwTimer = setInterval(gwTick, 1000);
    setTimeout(renderGiveaway, 50);
  });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "gwTg") try { localStorage.setItem("ms-gw-tg", e.target.value.trim()); } catch (x) {}
  });
  function joinGiveaway() {
    if (!loggedIn()) return openLogin(joinGiveaway, { t: "giveaway" });
    var pend = gwPending();
    Promise.all(pend.map(function (id) { return api("POST", "/api/giveaway/task", { sponsorId: id }); })).then(function () {
      gwSavePending([]);
      var tg = ""; try { tg = ($("#gwTg") && $("#gwTg").value.trim()) || localStorage.getItem("ms-gw-tg") || ""; } catch (e) {}
      return api("POST", "/api/giveaway/join", { tg: tg });
    }).then(function (r) {
      if (r.data.needTg) { toast(r.data.error, true); var i = $("#gwTg"); if (i) i.focus(); return; }
      if (r.data.needCaptcha) return openCaptcha(joinGiveaway);
      if (r.data.needTasks) { toast(r.data.error, true); return load(); }
      if (!r.ok) return toast(r.data.error || "Не получилось", true);
      S.giveaway.joined = true; renderGiveaway(); toast("Ты в розыгрыше!");
    });
  }

  // ---------- спонсоры ----------
  function renderSponsors() {
    $("#sponsorList").innerHTML = S.sponsors.map(function (s) {
      return '<a class="sp px" ' + spLink(s) + ">" +
        (s.required ? '<span class="req">обязательно</span>' : "") +
        spAv(s) + '<span><b>' + esc(s.name) + '</b><small>' + esc(s.descr) + "</small>" + (isDl(s.url) ? '<em class="dl">⬇ Скачать</em>' : "") + "</span></a>";
    }).join("") +
      // свободное место под рекламу — ведёт на почту для сотрудничества
      '<a class="sp px sp-ad" href="mailto:mineslaysup000@gmail.com"><span class="av ad-av">+</span>' +
      '<span><b>Тут могла быть ваша реклама</b><small class="ad-mail">mineslaysup000<wbr>@gmail.com</small></span></a>';
    // широкий логотип (баннер) показываем целиком, а не обрезанным квадратом
    $$(".av.img img").forEach(function (im) {
      var f = function () { if (im.naturalWidth > im.naturalHeight * 1.4) { im.parentNode.classList.add("wide"); var c = im.closest(".sp"); if (c) c.classList.add("sp-wide"); } };
      if (im.complete) f(); else im.addEventListener("load", f);
    });
    // ссылки внизу: спонсоры + «ТГК Kadro» сразу после Kadro (зашито в код)
    $("#footLinks").innerHTML = S.sponsors.map(function (s, i) {
      return '<a href="' + esc(s.url || "#") + '" target="_blank" rel="noopener">' + esc(s.name) + "</a>" +
        (i === 0 ? ' <a href="' + KADRO.tg + '" target="_blank" rel="noopener" data-kdc="footer-tg">ТГК Kadro</a>' : "");
    }).join(" ");
  }

  // ---------- победители ----------
  function renderWinners() {
    var w = S.results, sec = $("#winners");
    sec.hidden = !(w && w.length);
    if (!w || !w.length) return;
    $("#winList").innerHTML = w.map(function (x) {
      return '<div class="win px"><div class="win-fig">' + figure(x, 4, "full") + '<span class="win-ic">' + iconSVG(x.icon, 40) + "</span></div>" +
        "<small>" + esc(x.nomination) + "</small><b>" + esc(x.name) + "</b>" +
        (x.yt ? '<a class="lnk" href="' + esc(x.yt) + '" target="_blank" rel="noopener" title="' + esc(linkTitle(x.yt)) + '" aria-label="' + esc(linkTitle(x.yt) + " — " + x.name) + '">' + YT_PX + "</a>" : "") + "</div>";
    }).join("");
    paint($("#winList"));
  }

  // ---------- отсчёт до церемонии (под заголовком на первом экране) ----------
  var cdT;
  function renderCountdown() {
    var at = S.event.at ? Date.parse(S.event.at) : 0, box = $("#heroCd");
    clearInterval(cdT);
    box.hidden = !at;
    if (!at) return;
    function cell(v, l) { return '<div class="cd-c"><b>' + pad(v) + "</b><small>" + l + "</small></div>"; }
    function tick() {
      var left = at - Date.now();
      if (left <= 0) {
        box.innerHTML = '<p class="cd-live">Церемония идёт!</p>' + (S.event.stream ? '<a class="btn btn-main" href="' + esc(S.event.stream) + '" target="_blank" rel="noopener">Смотреть трансляцию</a>' : "");
        clearInterval(cdT); return;
      }
      var d = Math.floor(left / 864e5), h = Math.floor(left % 864e5 / 36e5), m = Math.floor(left % 36e5 / 6e4), sec = Math.floor(left % 6e4 / 1000);
      box.innerHTML = '<small class="cd-cap">До начала премии</small><div class="cd">' + cell(d, plural(d, "день", "дня", "дней")) + '<i aria-hidden="true">:</i>' +
        cell(h, plural(h, "час", "часа", "часов")) + '<i aria-hidden="true">:</i>' + cell(m, plural(m, "минута", "минуты", "минут")) + '<i aria-hidden="true">:</i>' + cell(sec, plural(sec, "секунда", "секунды", "секунд")) + "</div>";
    }
    tick(); cdT = setInterval(tick, 1000);
  }

  // ---------- предложка: выбор номинации ----------
  function renderSuggestSelect() {
    var sel = $("#sgNom"), cur = sel.value;
    sel.innerHTML = '<option value="">— выбери —</option>' + S.groups.map(function (g) {
      return '<optgroup label="' + esc(g.title) + '">' + g.nominations.map(function (n) {
        return '<option value="' + n.id + '">' + esc(n.title) + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
    sel.value = cur;
    $("#suggest").hidden = S.stage === 2;
  }

  function renderAll() {
    renderAcc(); renderHero(); renderAbout(); renderGroups(); renderGiveaway(); renderSponsors();
    renderWinners(); renderCountdown(); renderSuggestSelect();
    $("#closed").hidden = S.votingOpen;
    $("#final").hidden = !(S.stage === 2 && S.votingOpen);
    var nees = {}; allNoms().forEach(function (n) { n.nominees.forEach(function (x) { nees[x.name.toLowerCase()] = 1; }); });
  }

  var firstLoad = true;
  function load() {
    return api("GET", "/api/state").then(function (r) {
      if (!r.ok) { $("#groups").innerHTML = '<p class="loading err">Не удалось загрузить номинации. Обнови страницу.</p>'; return; }
      S = r.data; renderAll();
      if (firstLoad) { firstLoad = false; afterRedirect(); hideLoader(); }
    });
  }
  function hideLoader() { var l = $("#loader"); if (!l || l.classList.contains("off")) return; l.classList.add("off"); setTimeout(function () { l.remove(); }, 500); }
  setTimeout(hideLoader, 6000); // на случай, если сервер не ответил

  // Возврат с VK/Яндекса/Google/Twitch: показать результат и продолжить начатое
  function afterRedirect() {
    var m = /[?&]login=(ok|error|off|consent)/.exec(location.search);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.hash);
    if (m[1] === "ok" && loggedIn()) { var hadPending = false; try { hadPending = !!sessionStorage.getItem("ms-pending"); } catch (e) {} if (hadPending) { toast("Ты вошёл!"); runPending(); } else welcome(false); }
    else if (m[1] === "error") toast("Не удалось войти. Попробуй ещё раз.", true);
    else if (m[1] === "consent") { openLogin(); toast("Отметь согласие на обработку персональных данных", true); }
    else toast("Этот способ входа пока не настроен", true);
  }
  function setPending(p) { try { sessionStorage.setItem("ms-pending", JSON.stringify(p)); } catch (e) {} }
  function runPending() {
    var p = null;
    try { p = JSON.parse(sessionStorage.getItem("ms-pending") || "null"); sessionStorage.removeItem("ms-pending"); } catch (e) {}
    if (!p) return;
    if (p.t === "vote") vote(p.nom, p.nee);
    if (p.t === "giveaway") joinGiveaway();
    if (p.t === "suggest") {
      $("#sgNom").value = p.nom || ""; $("#sgMc").value = p.mc || ""; $("#sgYt").value = p.yt || ""; $("#sgCm").value = p.cm || ""; $("#sgRule").checked = true;
      sendSuggest(p.nom, p.mc, p.yt, p.cm, function () { $("#suggestForm").reset(); });
    }
  }

  // ---------- голосование: выбор → подтверждение → «Голос отправлен!» ----------
  function openVote(id) {
    var n = findNom(id); if (!n) return;
    if (!S.votingOpen) return toast("Голосование закрыто", true);
    var mine = S.myVotes[n.id];
    var tiles = sortFigs(n.nominees).map(function (x) {
      return '<div class="tile-w"><button class="tile" type="button" data-nee="' + x.id + '"' + (x.id === mine ? ' aria-current="true"' : "") + ">" +
        '<span class="tile-fig">' + figure(x, 4, "full") + "</span><b>" + esc(x.name) + "</b>" +
        '<span class="tile-act">' +
        (x.yt ? '<span class="lnk" role="link" tabindex="0" data-yt="' + esc(x.yt) + '" title="' + esc(linkTitle(x.yt)) + '" aria-label="' + esc(linkTitle(x.yt) + " — " + x.name) + '">' + YT_PX + "</span>" : "") +
        '<span class="pick-btn">' + (x.id === mine ? "Твой выбор" : "Выбрать") + "</span></span></button></div>";
    }).join("");
    var body = openModal(
      '<div class="m-h"><div class="slot">' + iconSVG(n.icon, 48) + "</div><div>" +
      (S.stage === 2 ? '<span class="chip">Финал</span>' : "") + H2("Выбери номинанта в номинации «" + esc(n.title) + "»") + "</div></div>" +
      (n.descr ? '<p class="m-sub">' + esc(n.descr) + "</p>" : "") +
      '<div class="tiles">' + (tiles || '<p class="note">Номинантов пока нет.</p>') + "</div>" +
      (S.stage === 1 ? '<div class="m-more"><button class="link" type="button" id="sgToggle">Нет твоего номинанта? Предложить другого</button>' +
        '<form class="mini-sg" id="mSg" hidden novalidate><div class="two"><input id="mSgMc" maxlength="32" placeholder="Ник в Minecraft"><input id="mSgYt" maxlength="300" placeholder="Ссылка: YouTube, TikTok, Twitch…"></div>' +
        '<label class="check"><input type="checkbox" id="mSgRule"> У канала меньше 200 тысяч подписчиков</label>' +
        '<button class="btn btn-main" type="submit">Отправить</button></form></div>' : ""), "wide");
    paint(body);
    $$(".tile", body).forEach(function (t) {
      t.addEventListener("click", function (e) {
        var y = e.target.closest("[data-yt]"); // скрепка внутри карточки — открываем ссылку, а не голосуем
        if (y) { e.stopPropagation(); window.open(y.getAttribute("data-yt"), "_blank", "noopener"); return; }
        confirmVote(n, Number(t.getAttribute("data-nee")));
      });
      var yk = $("[data-yt]", t);
      if (yk) yk.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); window.open(yk.getAttribute("data-yt"), "_blank", "noopener"); } });
    });
    var tg = $("#sgToggle", body);
    if (tg) tg.addEventListener("click", function () { var f = $("#mSg"); f.hidden = !f.hidden; if (!f.hidden) $("#mSgMc").focus(); });
    var mf = $("#mSg", body);
    if (mf) mf.addEventListener("submit", function (e) {
      e.preventDefault();
      var mc = $("#mSgMc").value.trim(), yt = $("#mSgYt").value.trim();
      if (!mc) return toast("Укажи ник в Minecraft", true);
      if (!yt) return toast("Укажи ссылку на канал или соцсеть", true);
      if (!$("#mSgRule").checked) return toast("Подтверди, что у канала меньше 200 тысяч подписчиков", true);
      sendSuggest(n.id, mc, yt, "", function () { mf.reset(); mf.hidden = true; });
    });
  }

  function confirmVote(n, neeId) {
    var x = n.nominees.filter(function (y) { return y.id === neeId; })[0]; if (!x) return;
    var body = openModal('<div class="confirm">' + H2("Уверен в своём выборе?") +
      '<div class="c-fig">' + figure(x, 6, "full") + "</div>" +
      '<p class="c-name">' + esc(x.name) + '</p><p class="m-sub">в номинации «' + esc(n.title) + "»</p>" +
      '<div class="c-btns"><button class="btn" type="button" id="cBack">Назад</button><button class="btn btn-gold btn-xl" type="button" id="cOk" autofocus>Подтвердить</button></div></div>', "sm");
    paint(body);
    $("#cBack").addEventListener("click", function () { openVote(n.id); });
    $("#cOk").addEventListener("click", function () { vote(n.id, neeId); });
  }

  function voted(nomId, neeId) {
    S.myVotes[nomId] = neeId; renderGroups();
    sfx("levelup", 0.45);
    var left = allNoms().filter(function (n) { return !S.myVotes[n.id] && n.nominees.length; });
    var body = openModal('<div class="confirm">' + '<div class="done-ic">' + iconSVG("trophy", 96) + "</div>" + H2("Голос отправлен!") +
      '<p class="m-sub">' + (left.length ? "Осталось " + left.length + " " + plural(left.length, "номинация", "номинации", "номинаций") + " без твоего голоса." : "Ты проголосовал во всех номинациях. Спасибо!") + "</p>" +
      '<div class="c-btns">' + (left.length ? '<button class="btn btn-gold btn-xl" type="button" id="dNext" autofocus>Следующая номинация</button>' : "") +
      '<button class="btn" type="button" id="dHome">На главную</button></div></div>', "sm");
    if (left.length) $("#dNext", body).addEventListener("click", function () { openVote(left[0].id); });
    $("#dHome", body).addEventListener("click", closeModal);
  }

  function vote(nomId, neeId) {
    var again = function () { vote(nomId, neeId); };
    if (!loggedIn()) return openLogin(again, { t: "vote", nom: nomId, nee: neeId });
    if (!S.me.tg && !S.requireTg && needSoftSubs()) return openSoftSubs(again);
    var b = $("#cOk"); if (b) { b.disabled = true; b.textContent = "Отправляем…"; }
    api("POST", "/api/vote", { nominationId: nomId, nomineeId: neeId }).then(function (r) {
      if (r.ok) voted(nomId, neeId);
      else if (r.status === 401) openLogin(again, { t: "vote", nom: nomId, nee: neeId });
      else if (r.data.needCaptcha) openCaptcha(again);
      else if (r.data.needSubs) openSubs(r.data.channels, again);
      else if (r.data.needTelegram) openNeedTg(again, { t: "vote", nom: nomId, nee: neeId });
      else {
        toast(r.data.error || "Не получилось", true);
        if (b) { b.disabled = false; b.textContent = "Подтвердить"; }
      }
    });
  }

  // Подписку можно проверить только у входа через Telegram. Остальным показываем каналы один раз
  function requiredSponsors() { return S.sponsors.filter(function (s) { return s.required; }); }
  function needSoftSubs() {
    if (!requiredSponsors().length) return false;
    try { return !localStorage.getItem("ms-subs-ok"); } catch (e) { return true; }
  }
  function subsList(ch, checkable) {
    return ch.map(function (c) {
      var st = checkable ? (c.ok ? '<span class="st ok">✓</span>' : '<span class="st no">✕</span>') : '<span class="st">★</span>';
      var u = c.sub || c.url;
      return "<li>" + st + "<b>" + esc(c.name) + "</b>" + (checkable && c.ok ? "" : '<a class="btn btn-sm btn-tg" href="' + esc(u) + '" target="_blank" rel="noopener">Подписаться</a>') + "</li>";
    }).join("");
  }
  function openSoftSubs(after) {
    openModal(H2("Подпишись на спонсоров") + '<p class="m-sub">Голосование проходит при поддержке этих каналов. Подпишись — это бесплатно и помогает премии.</p>' +
      '<ul class="subs">' + subsList(requiredSponsors(), false) + "</ul>" +
      '<button class="btn btn-gold" type="button" id="softOk" style="width:100%">Готово, голосовать</button>', "sm");
    $("#softOk").addEventListener("click", function () {
      try { localStorage.setItem("ms-subs-ok", "1"); } catch (e) {}
      after();
    });
  }
  function openSubs(channels, after) {
    openModal(H2("Подпишись на спонсоров") + '<p class="m-sub">Голос засчитается после подписки на эти каналы. Подпишись и нажми «Проверить».</p>' +
      '<ul class="subs" id="subList">' + subsList(channels, true) + "</ul>" +
      '<button class="btn btn-gold" type="button" id="subCheck" style="width:100%">Я подписался — проверить</button>', "sm");
    $("#subCheck").addEventListener("click", function () {
      var b = this; b.disabled = true; b.textContent = "Проверяем…";
      api("GET", "/api/subs").then(function (r) {
        b.disabled = false; b.textContent = "Я подписался — проверить";
        if (r.ok && r.data.ok) after();
        else if (r.ok) { $("#subList").innerHTML = subsList(r.data.channels, true); toast("Подписка пока не видна", true); }
        else toast(r.data.error || "Ошибка проверки", true);
      });
    });
  }
  function openNeedTg(after, pending) {
    openModal(H2("Нужен Telegram") + '<p class="m-sub">Голосовать можно только через Telegram — так сайт проверяет подписку на спонсоров. Выйди и зайди через Telegram.</p>' +
      '<button class="btn btn-tg" type="button" id="toTg" style="width:100%">Войти через Telegram</button>', "sm");
    $("#toTg").addEventListener("click", function () {
      api("POST", "/api/auth/logout", {}).then(function () { return load(); }).then(function () { openLogin(after, pending, true); });
    });
  }

  // ---------- капча ----------
  var capReady = null;
  function loadCaptcha() {
    if (capReady) return capReady;
    var c = S.captcha;
    capReady = new Promise(function (ok, fail) {
      window.__capOnload = ok;
      var sc = document.createElement("script");
      sc.async = true;
      sc.src = c.provider === "yandex" ? "https://smartcaptcha.yandexcloud.net/captcha.js?render=onload&onload=__capOnload"
        : "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__capOnload";
      sc.onerror = function () { capReady = null; fail(); };
      document.head.appendChild(sc);
    });
    return capReady;
  }
  function renderCaptcha(box, cb) {
    if (!S.captcha) { cb(""); return; }
    box.innerHTML = '<span class="note">Загружаем капчу…</span>';
    loadCaptcha().then(function () {
      box.innerHTML = "";
      if (S.captcha.provider === "yandex") window.smartCaptcha.render(box, { sitekey: S.captcha.site, hl: "ru", callback: cb });
      else window.turnstile.render(box, { sitekey: S.captcha.site, language: "ru", theme: "dark", callback: cb });
    }).catch(function () { box.innerHTML = '<span class="err">Капча не загрузилась. Проверь интернет и обнови страницу.</span>'; });
  }
  function openCaptcha(after) {
    openModal(H2("Ты не бот?") + '<p class="m-sub">Одна проверка — и следующие 12 часов голосуешь без неё.</p><div class="capbox" id="capBox"></div>', "sm");
    renderCaptcha($("#capBox"), function (token) {
      api("POST", "/api/captcha", { token: token }).then(function (r) {
        if (!r.ok) { toast(r.data.error || "Капча не прошла", true); return openCaptcha(after); }
        after();
      });
    });
  }

  // ---------- вход ----------
  var IC_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  var IC_T = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M4.3 2 3 5.4v14h4.6V22h2.6l2.5-2.6h3.8L22 13.9V2H4.3zm15.4 10.8-2.9 2.9h-4.6l-2.5 2.5v-2.5H5.8V3.9h13.9v8.9zM17 6.8v5h-1.9v-5H17zm-4.7 0v5h-1.9v-5h1.9z"/></svg>';
  var IC_M = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M2 4h20v16H2V4zm2 2v.5l8 5 8-5V6H4zm16 2.8-8 5-8-5V18h16V8.8z"/></svg>';
  var IC_Y = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fc3f1d"/><path fill="#fff" d="M13.3 6.3h-1c-1.8 0-2.8.9-2.8 2.3 0 1.6.7 2.4 2.1 3.3l1.2.8-3.3 5H7l3-4.5C8.3 12 7.3 10.8 7.3 8.8c0-2.5 1.7-4.2 5-4.2h3.2v14.8h-2.2V6.3z"/></svg>';

  // ---------- вход и регистрация ----------
  // Свой аккаунт: ник + почта + пароль (почта подтверждается кодом). Плюс VK/Google/Яндекс/Twitch/Telegram, если подключены ключи.
  function openLogin(after, pending, onlyTg) {
    var L = S.login, mail = L.email || L.dev;
    onlyTg = false; // вход через Telegram убран: только почта, VK и Google
    // кнопка VK/Google: настоящая, если в .env есть ключи; в тестовом режиме — тестовый вход; иначе её нет
    var social = function (p, cls, ic, label) {
      if (L[p]) return '<a class="btn ' + cls + '" href="/auth/' + p + '" data-oauth>' + ic + label + "</a>";
      return L.dev ? '<button class="btn ' + cls + '" type="button" data-test="' + p + '">' + ic + label + "</button>" : "";
    };
    var soc = social("vk", "btn-vk", ICON.vk, "Войти через VK ID") + social("google", "btn-google", IC_G, "Войти через Google");
    var pdSaved = false; try { pdSaved = localStorage.getItem("ms-pd") === "1"; } catch (e) {}
    var h = H2("Вход и регистрация") +
      '<label class="check pd-ok"><input type="checkbox" id="pdOk"' + (pdSaved ? " checked" : "") + '> <span>Я даю <a href="/consent" target="_blank" rel="noopener">согласие на обработку персональных данных</a> и ознакомлен(а) с <a href="/privacy" target="_blank" rel="noopener">политикой</a></span></label>' +
      (soc ? '<div class="logins">' + soc + '</div><p class="or"><span>или по почте</span></p>' : "");
    if (!onlyTg) {
      h += '<div class="tabs" role="tablist"><button type="button" role="tab" data-tab="in" aria-selected="true">Вход</button>' +
        '<button type="button" role="tab" data-tab="reg" aria-selected="false">Регистрация</button></div>' +
        // вход по паролю
        '<div data-pane="in"><form class="mailf" id="pwForm" novalidate>' +
        '<input id="pwLogin" autocomplete="username" placeholder="Почта или ник" maxlength="254">' +
        '<input id="pwPass" type="password" autocomplete="current-password" placeholder="Пароль" maxlength="128">' +
        '<button class="btn btn-gold" type="submit" style="width:100%">Войти</button></form>' +
        (mail ? '<p style="margin:10px 0 0"><button class="link" type="button" id="mailBtn">Забыл пароль? Войти кодом с почты</button></p>' +
          '<form class="mailf" id="mailForm" hidden novalidate>' +
          '<div id="mailStep1"><input id="mailAddr" type="email" inputmode="email" autocomplete="email" placeholder="твоя@почта.ru" maxlength="254">' +
          '<div class="capbox" id="mailCap"' + (S.captcha ? "" : " hidden") + '></div>' +
          '<button class="btn btn-main" type="submit" style="width:100%">Получить код</button></div>' +
          '<div id="mailStep2" hidden><p class="note" id="mailNote">Код отправлен на <b id="mailTo"></b>. Проверь «Спам», если не видно.</p>' +
          '<input id="mailCode" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">' +
          '<button class="btn btn-gold" type="button" id="mailVerify" style="width:100%">Войти</button>' +
          '<p style="margin:10px 0 0"><button class="link" type="button" id="mailBack">Другая почта или отправить ещё раз</button></p></div></form>' : "") +
        "</div>" +
        // регистрация
        '<div data-pane="reg" hidden>' + (mail ?
          '<form class="mailf" id="regForm" novalidate><div id="regStep1">' +
          '<input id="regName" autocomplete="nickname" placeholder="Ник (3–24 символа)" maxlength="24">' +
          '<input id="regMail" type="email" inputmode="email" autocomplete="email" placeholder="Почта" maxlength="254">' +
          '<input id="regPass" type="password" autocomplete="new-password" placeholder="Пароль (от 8 символов)" maxlength="128">' +
          '<input id="regPass2" type="password" autocomplete="new-password" placeholder="Повтори пароль" maxlength="128">' +
          '<div class="capbox" id="regCap"' + (S.captcha ? "" : " hidden") + '></div>' +
          '<button class="btn btn-gold" type="submit" style="width:100%">Создать аккаунт</button></div>' +
          '<div id="regStep2" hidden><p class="note" id="regNote">Мы отправили код на <b id="regTo"></b>. Введи его, чтобы подтвердить почту.</p>' +
          '<input id="regCode" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">' +
          '<button class="btn btn-gold" type="button" id="regVerify" style="width:100%">Подтвердить</button>' +
          '<p style="margin:10px 0 0"><button class="link" type="button" id="regBack">Изменить данные</button></p></div></form>'
          : '<p class="err">Регистрация по почте заработает, когда администратор настроит отправку писем (SMTP в .env).</p>') + "</div>";
    }
    if (L.dev) h += '<details class="devlogin"><summary>Тестовый режим (для разработки)</summary>' +
      '<p class="note">Включён DEV_LOGIN: ключи VK/Google ещё не подключены, поэтому их кнопки входят тестовым аккаунтом, а без SMTP код с почты показывается прямо на экране. На боевом сайте DEV_LOGIN выключить.</p>' +
      '<form id="devForm" style="margin-top:10px"><input id="devName" maxlength="32" placeholder="Вход по нику" required><button class="btn btn-main" type="submit">Войти</button></form></details>';
    h += '<p class="note" style="margin-top:14px">Один аккаунт — один голос в каждой номинации. Пароль хранится только в зашифрованном виде.</p>';
    openModal(h, "sm");

    function done(r) {
      if (!r.ok) return toast(r.data.error || "Не удалось войти", true);
      load().then(function () { closeModal(); if (after) { toast("Ты вошёл!"); after(); } else welcome(false); });
    }
    var cap = function (box, set) { if (S.captcha) renderCaptcha(box, set); };

    // вкладки
    $$("[data-tab]", mBody).forEach(function (t) {
      t.addEventListener("click", function () {
        var k = t.getAttribute("data-tab");
        $$("[data-tab]", mBody).forEach(function (x) { x.setAttribute("aria-selected", x === t); });
        $$("[data-pane]", mBody).forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== k; });
        if (k === "reg" && $("#regCap") && !$("#regCap").dataset.on) { $("#regCap").dataset.on = 1; cap($("#regCap"), function (v) { regCap = v; }); }
        var f = $("[data-pane='" + k + "'] input", mBody); if (f) f.focus();
      });
    });

    // вход по паролю
    var pw = $("#pwForm");
    if (pw) pw.addEventListener("submit", function (e) {
      e.preventDefault();
      var l = $("#pwLogin").value.trim(), p = $("#pwPass").value;
      if (!l || !p) return toast("Введи почту или ник и пароль", true);
      api("POST", "/api/auth/password", { login: l, password: p }).then(done);
    });

    // регистрация
    var rf = $("#regForm"), regCap = "", regMail = "";
    if (rf) {
      rf.addEventListener("submit", function (e) {
        e.preventDefault();
        var n = $("#regName").value.trim(), m = $("#regMail").value.trim(), p = $("#regPass").value;
        if (!/^[A-Za-zА-Яа-яЁё0-9_]{3,24}$/.test(n)) return toast("Ник: 3–24 символа, буквы, цифры и _", true);
        if (!/^\S+@\S+\.\S+$/.test(m)) return toast("Проверь адрес почты", true);
        if (p.length < 8) return toast("Пароль — от 8 символов", true);
        if (p !== $("#regPass2").value) return toast("Пароли не совпадают", true);
        if (S.captcha && !regCap) return toast("Пройди капчу", true);
        if (!pdOk()) return;
        var b = $("#regStep1 button"); b.disabled = true; b.textContent = "Отправляем код…";
        api("POST", "/api/auth/register/start", { name: n, email: m, password: p, captcha: regCap, consent: true }).then(function (r) {
          b.disabled = false; b.textContent = "Создать аккаунт";
          if (!r.ok) {
            toast(r.data.error || "Не получилось", true);
            if (r.data.captchaFail) { regCap = ""; cap($("#regCap"), function (v) { regCap = v; }); }
            return;
          }
          regMail = m;
          $("#regStep1").hidden = true; $("#regStep2").hidden = false; $("#regTo").textContent = m; $("#regCode").focus();
          if (r.data.devCode) { $("#regNote").innerHTML = "Тестовый режим: почта не настроена, письмо не уходит. Код: <b>" + r.data.devCode + "</b>"; $("#regCode").value = r.data.devCode; }
        });
      });
      var regVerify = function () {
        var c = $("#regCode").value.replace(/\D/g, "");
        if (c.length !== 6) return toast("Код — 6 цифр", true);
        api("POST", "/api/auth/register/verify", { email: regMail, code: c }).then(function (r) {
          if (!r.ok) return toast(r.data.error || "Не получилось", true);
          load().then(function () { closeModal(); if (after) { toast("Аккаунт создан!"); after(); } else welcome(true); });
        });
      };
      $("#regVerify").addEventListener("click", regVerify);
      $("#regCode").addEventListener("input", function () { if (this.value.replace(/\D/g, "").length === 6) regVerify(); });
      $("#regBack").addEventListener("click", function () {
        $("#regStep2").hidden = true; $("#regStep1").hidden = false; regCap = ""; cap($("#regCap"), function (v) { regCap = v; });
      });
    }

    window.onTelegramAuth = function (user) { api("POST", "/api/auth/telegram", user).then(done); };
    if (L.telegram && $("#tgbox")) {
      var sc = document.createElement("script");
      sc.async = true; sc.src = "https://telegram.org/js/telegram-widget.js?22";
      sc.setAttribute("data-telegram-login", L.bot); sc.setAttribute("data-size", "large");
      sc.setAttribute("data-radius", "0"); sc.setAttribute("data-onauth", "onTelegramAuth(user)");
      sc.onerror = function () { $("#tgbox").innerHTML = '<span class="err">Telegram не загрузился. Проверь интернет или VPN.</span>'; };
      var box = $("#tgbox"); box.innerHTML = ""; box.appendChild(sc);
    }
    // VK/Яндекс/Google/Twitch уводят на свой сайт — запоминаем, что человек хотел сделать
    var pdOk = function () { var c = $("#pdOk"); if (c && c.checked) { try { localStorage.setItem("ms-pd", "1"); } catch (e) {} return true; } toast("Отметь согласие на обработку персональных данных", true); if (c) c.focus(); return false; };
    $$("[data-oauth]", mBody).forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (!pdOk()) return e.preventDefault();
        if (a.href.indexOf("pd=1") < 0) a.href += (a.href.indexOf("?") < 0 ? "?" : "&") + "pd=1";
        if (pending) setPending(pending);
      });
    });
    $$("[data-test]", mBody).forEach(function (b) {
      b.addEventListener("click", function () { api("POST", "/api/auth/dev", { via: b.getAttribute("data-test") }).then(done); });
    });

    // вход кодом с почты (если забыл пароль)
    var mf = $("#mailForm");
    if (mf) {
      var capToken = "", addr = "";
      $("#mailBtn").addEventListener("click", function () {
        mf.hidden = false; this.hidden = true; pw.hidden = true; $("#mailAddr").focus();
        cap($("#mailCap"), function (t) { capToken = t; });
      });
      mf.addEventListener("submit", function (e) {
        e.preventDefault();
        addr = $("#mailAddr").value.trim();
        if (!/^\S+@\S+\.\S+$/.test(addr)) return toast("Проверь адрес почты", true);
        if (S.captcha && !capToken) return toast("Пройди капчу", true);
        var b = $("#mailStep1 button"); b.disabled = true; b.textContent = "Отправляем…";
        api("POST", "/api/auth/email/start", { email: addr, captcha: capToken }).then(function (r) {
          b.disabled = false; b.textContent = "Получить код";
          if (!r.ok) {
            toast(r.data.error || "Не получилось", true);
            if (r.data.captchaFail) { capToken = ""; cap($("#mailCap"), function (t) { capToken = t; }); }
            return;
          }
          $("#mailStep1").hidden = true; $("#mailStep2").hidden = false; $("#mailTo").textContent = addr; $("#mailCode").focus();
          if (r.data.devCode) { $("#mailNote").innerHTML = "Тестовый режим: почта не настроена, письмо не уходит. Код: <b>" + r.data.devCode + "</b>"; $("#mailCode").value = r.data.devCode; }
        });
      });
      var verify = function () {
        var code = $("#mailCode").value.replace(/\D/g, "");
        if (code.length !== 6) return toast("Код — 6 цифр", true);
        api("POST", "/api/auth/email/verify", { email: addr, code: code }).then(done);
      };
      $("#mailVerify").addEventListener("click", verify);
      $("#mailCode").addEventListener("input", function () { if (this.value.replace(/\D/g, "").length === 6) verify(); });
      $("#mailBack").addEventListener("click", function () {
        $("#mailStep2").hidden = true; $("#mailStep1").hidden = false; capToken = "";
        cap($("#mailCap"), function (t) { capToken = t; });
      });
    }
    var df = $("#devForm");
    if (df) df.addEventListener("submit", function (e) {
      e.preventDefault();
      api("POST", "/api/auth/dev", { name: $("#devName").value }).then(done);
    });
  }

  // после входа — что дальше
  function welcome(isNew) {
    var all = allNoms().filter(function (n) { return n.nominees.length; }), done = all.filter(function (n) { return S.myVotes[n.id]; }).length;
    var list = "<li>Голосуй в каждой номинации — один голос, до конца этапа его можно поменять" + (all.length ? " (ты проголосовал в " + done + " из " + all.length + ")" : "") + "</li>" +
      (S.stage !== 2 ? "<li>Предлагай своих номинантов — форма внизу страницы</li>" : "") +
      (S.giveaway && !S.giveaway.winner ? "<li>Участвуй в розыгрыше: " + esc(S.giveaway.prize || S.giveaway.title) + "</li>" : "");
    var body = openModal('<div class="confirm">' + H2(isNew ? "Аккаунт создан!" : "Ты вошёл!") +
      '<p class="m-sub">Ты на сайте как <b>' + esc(S.me.name) + "</b>. Теперь можно:</p><ul class=\"wl\">" + list + "</ul>" +
      '<div class="c-btns"><button class="btn btn-gold btn-xl" type="button" id="wGo" autofocus>К номинациям</button><button class="btn" type="button" id="wClose">Позже</button></div></div>', "sm");
    $("#wGo", body).addEventListener("click", function () { closeModal(); var t = $("#noms"); if (t) t.scrollIntoView({ behavior: "smooth" }); });
    $("#wClose", body).addEventListener("click", closeModal);
  }

  // аккаунт: ник, почта, смена пароля
  function openAccount() {
    var m = S.me;
    openModal(H2("Аккаунт") + '<p class="m-sub"><b>' + esc(m.name) + "</b>" + (m.email ? "<br>" + esc(m.email) : "") + "</p>" +
      '<form class="mailf" id="setPw" novalidate><input id="np1" type="password" autocomplete="new-password" placeholder="' + (m.pass ? "Новый пароль" : "Задай пароль, чтобы входить по нику") + '" maxlength="128">' +
      '<input id="np2" type="password" autocomplete="new-password" placeholder="Повтори пароль" maxlength="128">' +
      '<button class="btn btn-main" type="submit" style="width:100%">' + (m.pass ? "Сменить пароль" : "Сохранить пароль") + "</button></form>", "sm");
    $("#setPw").addEventListener("submit", function (e) {
      e.preventDefault();
      var p = $("#np1").value;
      if (p.length < 8) return toast("Пароль — от 8 символов", true);
      if (p !== $("#np2").value) return toast("Пароли не совпадают", true);
      api("POST", "/api/auth/set-password", { password: p }).then(function (r) {
        if (!r.ok) return toast(r.data.error || "Не получилось", true);
        load().then(function () { closeModal(); toast("Пароль сохранён"); });
      });
    });
  }

  // ---------- предложить номинанта ----------
  function sendSuggest(nom, mc, yt, cm, ok) {
    var again = function () { sendSuggest(nom, mc, yt, cm, ok); };
    if (!loggedIn()) return openLogin(again, { t: "suggest", nom: nom, mc: mc, yt: yt, cm: cm });
    api("POST", "/api/suggest", { nominationId: nom, mc: mc, name: mc, yt: yt, comment: cm }).then(function (r) {
      if (r.data.needCaptcha) return openCaptcha(again);
      if (!r.ok) return toast(r.data.error || "Не получилось", true);
      if (!modal.hidden && !$(".mini-sg", mBody)) closeModal();
      if (ok) ok();
      toast("Заявка отправлена! Мы её проверим.");
    });
  }
  $("#suggestForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var nom = Number($("#sgNom").value), mc = $("#sgMc").value.trim(), yt = $("#sgYt").value.trim();
    if (!nom) return toast("Выбери номинацию", true), $("#sgNom").focus();
    if (!mc) return toast("Укажи ник в Minecraft", true), $("#sgMc").focus();
    if (!yt) return toast("Укажи ссылку на канал или соцсеть", true), $("#sgYt").focus();
    if (!$("#sgRule").checked) return toast("Подтверди, что у канала меньше 200 тысяч подписчиков", true);
    sendSuggest(nom, mc, yt, $("#sgCm").value, function () { $("#suggestForm").reset(); });
  });

  // ---------- клики ----------
  document.addEventListener("click", function (e) {
    var t = e.target;
    var n = t.closest("[data-nom]"); if (n) return openVote(Number(n.getAttribute("data-nom")));
    var c = t.closest("[data-car]"); if (c) { carI += Number(c.getAttribute("data-car")); renderCarousel(); return; }
    var a = t.closest("[data-about]"); if (a) { aboutI = (aboutI + Number(a.getAttribute("data-about")) + S.about.length) % S.about.length; renderAbout(); return; }
    var d = t.closest("[data-dot]"); if (d) { aboutI = Number(d.getAttribute("data-dot")); renderAbout(); return; }
    if (t.closest("#loginBtn")) return openLogin(null);
    if (t.closest("#accBtn")) return openAccount();
    if (t.closest("#gwJoin")) return joinGiveaway();
    if (t.closest("#logout")) return api("POST", "/api/auth/logout", {}).then(function () { load(); toast("Ты вышел"); });
  });
  var burger = $("#burger"), nav = $("#nav");
  burger.addEventListener("click", function () {
    var open = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", open);
  });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); } });

  // ---------- первый экран: предметы и частицы ----------
  $$(".drop,.emblem [data-icon]").forEach(function (d) { d.innerHTML = iconSVG(d.getAttribute("data-icon"), 96); });

  // Снег из видео: чёрный фон + режим наложения screen = остаются только снежинки (работает во всех браузерах)
  // Кнопка со снежинкой в шапке включает/выключает снег, выбор запоминается
  (function snow() {
    var v = $("#snow"), btn = $("#snowBtn"), conn = navigator.connection || {}, on = !(REDUCED || conn.saveData), started = false, inView = true;
    try { var sv = localStorage.getItem("ms-snow"); if (sv) on = sv === "1"; } catch (e) {}
    var play = function () { if (!on || !inView) return; var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    function start() {
      if (started) return; started = true;
      v.src = "/video/snow.mp4";
      v.addEventListener("canplay", function () { if (on) v.classList.add("on"); }, { once: true });
      if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { inView = e[0].isIntersecting; if (inView) play(); else v.pause(); }).observe(v);
      else play();
    }
    function apply() {
      btn.classList.toggle("off", !on); btn.setAttribute("aria-pressed", on); btn.title = on ? "Снег: вкл" : "Снег: выкл";
      if (on) { start(); if (v.readyState > 2) v.classList.add("on"); play(); } else { v.classList.remove("on"); v.pause(); }
    }
    btn.innerHTML = '<svg viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M5 0h1v11H5zM0 5h11v1H0zM1 1h1v1H1zM2 2h1v1H2zM3 3h1v1H3zM9 1h1v1H9zM8 2h1v1H8zM7 3h1v1H7zM1 9h1v1H1zM2 8h1v1H2zM3 7h1v1H3zM9 9h1v1H9zM8 8h1v1H8zM7 7h1v1H7zM4 1h1v1H4zM6 1h1v1H6zM4 9h1v1H4zM6 9h1v1H6zM1 4h1v1H1zM1 6h1v1H1zM9 4h1v1H9zM9 6h1v1H9z"/></svg>';
    btn.addEventListener("click", function () { on = !on; try { localStorage.setItem("ms-snow", on ? "1" : "0"); } catch (e) {} apply(); });
    apply();
  })();

  (function particles() {
    var c = $("#particles"), x = c.getContext("2d"), w, h, dpr, P = [], stars = [], visible = true;
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = c.offsetWidth; h = c.offsetHeight;
      c.width = w * dpr; c.height = h * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size(); addEventListener("resize", size);
    for (var i = 0; i < 90; i++) stars.push({ x: Math.random(), y: Math.random() * .7, s: Math.random() < .2 ? 3 : 2, p: Math.random() * 6 });
    var COLORS = ["#add3c1", "#8cc0a8", "#a5cdba", "#77b095", "#c7e0d4"];
    for (var j = 0; j < 14; j++) P.push(spawn(true)); // немного фиолетовых искр — основной снег из видео
    function spawn(any) {
      return { x: Math.random(), y: any ? Math.random() : 1.02, v: .0006 + Math.random() * .0012, s: 2 + Math.floor(Math.random() * 3) * 2, c: COLORS[Math.floor(Math.random() * COLORS.length)], d: Math.random() * 6 };
    }
    function frame(t) {
      x.clearRect(0, 0, w, h);
      stars.forEach(function (s) {
        x.globalAlpha = .35 + .35 * Math.sin(t / 900 + s.p);
        x.fillStyle = "#fff"; x.fillRect(Math.round(s.x * w), Math.round(s.y * h), s.s, s.s);
      });
      P.forEach(function (p, k) {
        p.y -= p.v; p.x += Math.sin(t / 1000 + p.d) * .0003;
        if (p.y < -.02) P[k] = spawn(false);
        x.globalAlpha = Math.min(1, p.y * 1.6);
        x.fillStyle = p.c; x.fillRect(Math.round(p.x * w), Math.round(p.y * h), p.s, p.s);
      });
      x.globalAlpha = 1;
    }
    if (REDUCED) { frame(0); return; }
    if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(c);
    (function loop(t) { if (visible && !document.hidden) frame(t); requestAnimationFrame(loop); })(0);
  })();

  // ---------- звуки: клик по кнопкам и музыка на фоне ----------
  // Браузеры не дают играть звук до первого нажатия на странице — музыка стартует с первого клика.
  var SND = { click: true, music: true, ctx: null, buf: null, audio: null };
  try { SND.click = localStorage.getItem("ms-sound") !== "0"; SND.music = localStorage.getItem("ms-music") !== "0"; } catch (e) {}
  // короткие звуки: клик и level-up после голоса (выключаются той же кнопкой-динамиком)
  var SFX = { click: "/audio/click.mp3", levelup: "/audio/levelup.mp3" }, BUF = {};
  function loadClick() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || SND.ctx) return;
    SND.ctx = new AC();
    Object.keys(SFX).forEach(function (k) {
      fetch(SFX[k]).then(function (r) { return r.arrayBuffer(); })
        .then(function (ab) { return new Promise(function (ok, no) { SND.ctx.decodeAudioData(ab, ok, no); }); })
        .then(function (b) { BUF[k] = b; }).catch(function () {});
    });
  }
  function sfx(name, vol) {
    if (!SND.click) return;
    loadClick();
    var c = SND.ctx; if (!c || !BUF[name]) return;
    try {
      if (c.state === "suspended") c.resume();
      var src = c.createBufferSource(), g = c.createGain();
      src.buffer = BUF[name]; g.gain.value = vol; src.connect(g); g.connect(c.destination); src.start();
    } catch (e) {}
  }
  function clickSound() { sfx("click", 0.5); }
  // Фоновая музыка: треки идут друг за другом в случайном порядке, по кругу, без повтора подряд
  var TRACKS = ["/audio/wilted.mp3", "/audio/subwoofer-lullaby.mp3", "/audio/moog-city.mp3", "/audio/haggstrom.mp3"], queue = [], lastTrack = "";
  function nextTrack() {
    if (!queue.length) {
      queue = TRACKS.slice();
      for (var i = queue.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = queue[i]; queue[i] = queue[j]; queue[j] = t; }
      if (queue[0] === lastTrack && queue.length > 1) queue.push(queue.shift());
    }
    lastTrack = queue.shift(); return lastTrack;
  }
  function music(on) {
    if (on && !SND.audio) {
      SND.audio = new Audio(nextTrack()); SND.audio.volume = 0.3; SND.audio.preload = "auto";
      SND.audio.addEventListener("ended", function () { SND.audio.src = nextTrack(); if (SND.music && !document.hidden) music(true); });
      SND.audio.addEventListener("error", function () { setTimeout(function () { SND.audio.src = nextTrack(); if (SND.music) music(true); }, 1500); });
    }
    if (!SND.audio) return;
    if (on) { var pr = SND.audio.play(); if (pr && pr.catch) pr.catch(function () {}); } else SND.audio.pause();
  }
  var IC_SND = {
    on: '<path fill="currentColor" d="M0 3h2v4H0zM2 2h1v6H2zM3 1h1v8H3zM4 0h1v10H4zM6 3h1v4H6zM7 2h1v1H7zM7 7h1v1H7zM8 1h1v1H8zM8 8h1v1H8zM9 2h1v6H9z"/>',
    off: '<path fill="currentColor" d="M0 3h2v4H0zM2 2h1v6H2zM3 1h1v8H3zM4 0h1v10H4zM6 3h1v1H6zM7 4h1v1H7zM8 5h1v1H8zM9 6h1v1H9zM9 3h1v1H9zM8 4h1v1H8zM6 6h1v1H6z"/>',
    note: '<path fill="currentColor" d="M3 0h7v2H5v6H4v1H3v1H1V9H0V7h1V6h2zM8 2h2v5H9v1H8v1H6V8H5V6h1V5h2z"/>'
  };
  function svg10(p) { return '<svg viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">' + p + "</svg>"; }
  function renderSnd() {
    var b = $("#sndBtn"), m = $("#musBtn");
    b.innerHTML = svg10(SND.click ? IC_SND.on : IC_SND.off); b.setAttribute("aria-pressed", SND.click); b.title = SND.click ? "Звук кликов: вкл" : "Звук кликов: выкл";
    m.innerHTML = svg10(IC_SND.note); m.classList.toggle("off", !SND.music); m.setAttribute("aria-pressed", SND.music); m.title = SND.music ? "Музыка: вкл" : "Музыка: выкл";
  }
  function savePref(k, v) { try { localStorage.setItem(k, v ? "1" : "0"); } catch (e) {} }
  // ярлычок сбоку: открыть/закрыть панель
  (function () {
    var fx = $("#fx"), tab = $("#fxTab");
    function set(o) { fx.classList.toggle("open", o); tab.setAttribute("aria-expanded", o); }
    tab.addEventListener("click", function () { set(!fx.classList.contains("open")); });
    document.addEventListener("click", function (e) { if (!fx.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
  })();
  renderSnd(); loadClick(); // звук клика загружаем заранее, чтобы первый же клик был слышен
  $("#sndBtn").addEventListener("click", function () { SND.click = !SND.click; savePref("ms-sound", SND.click); renderSnd(); clickSound(); });
  $("#musBtn").addEventListener("click", function () { SND.music = !SND.music; savePref("ms-music", SND.music); renderSnd(); music(SND.music); });
  var started = false;
  document.addEventListener("pointerdown", function () {
    loadClick();
    if (!started) { started = true; if (SND.music) music(true); }
  }, true);
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("a,button,summary,label.btn,[role=button],[role=tab]");
    if (t && t.id !== "sndBtn" && !t.disabled) clickSound();
  }, true);
  // вкладка скрыта — музыку на паузу, вернулся — продолжаем
  document.addEventListener("visibilitychange", function () { if (SND.audio && SND.music) { if (document.hidden) SND.audio.pause(); else music(true); } });

  load();
})();
