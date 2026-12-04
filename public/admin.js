// MineSlay — админка
(function () {
  "use strict";
  var app = document.getElementById("app"), D = null, tab = "noms", sgFilter = "new", openNoms = {};
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var tt;
  function toast(t, bad) { var e = $("#toast"); e.textContent = t; e.classList.toggle("bad", !!bad); e.classList.add("on"); clearTimeout(tt); tt = setTimeout(function () { e.classList.remove("on"); }, 2600); }
  function api(method, url, body) {
    var o = { method: method, credentials: "same-origin", headers: {} };
    if (method !== "GET") { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(body === undefined ? {} : body); }
    return fetch(url, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; }); })
      .catch(function () { return { ok: false, data: { error: "Нет связи с сервером" } }; });
  }
  // запрос + перезагрузка данных
  function act(method, url, body, msg) {
    return api(method, url, body).then(function (r) {
      if (!r.ok) { toast(r.data.error || "Ошибка", true); return false; }
      if (msg) toast(msg);
      return load().then(function () { return true; });
    });
  }
  function fileData(input) {
    return new Promise(function (ok, fail) {
      var f = input.files && input.files[0]; if (!f) return fail();
      if (f.size > 2 * 1024 * 1024) { toast("Файл больше 2 МБ", true); return fail(); }
      var rd = new FileReader(); rd.onload = function () { ok(rd.result); }; rd.onerror = fail; rd.readAsDataURL(f);
    });
  }

  // ---------- вход ----------
  function loginView() {
    app.innerHTML = '<form class="card px form login" id="lf"><h1 style="font:400 20px var(--px2);margin:0 0 12px">Вход в админку</h1>' +
      '<label for="lg">Логин</label><input id="lg" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="логин админа" autofocus required>' +
      '<label for="pw" style="margin-top:10px">Пароль</label><input id="pw" type="password" autocomplete="current-password" required>' +
      '<button class="btn btn-main" type="submit" style="margin-top:16px;width:100%">Войти</button>' +
      '<p class="note" style="margin-top:14px">Вход только для админов. Логины и пароли — на ноуте-сервере в файле «MineSlay — пароли админки.txt» на рабочем столе.</p></form>';
    $("#lf").addEventListener("submit", function (e) {
      e.preventDefault();
      api("POST", "/api/admin/login", { login: $("#lg").value, password: $("#pw").value }).then(function (r) {
        if (!r.ok) return toast(r.data.error || "Ошибка", true);
        load();
      });
    });
  }

  function load() {
    return api("GET", "/api/admin/overview").then(function (r) {
      if (r.status === 403) { location.replace("/admin"); return; } // вход — на отдельной странице, код админки без входа не отдаётся
      if (!r.ok) { app.innerHTML = '<p class="err">' + esc(r.data.error || "Ошибка загрузки") + "</p>"; return; }
      D = r.data; $("#out").hidden = false; $("#who").textContent = "Вы: " + (D.adminName || "админ"); render();
    });
  }
  $("#out").addEventListener("click", function () { api("POST", "/api/auth/logout", {}).then(function () { location.href = "/"; }); });

  // ---------- общий вид ----------
  function render() {
    var st = D.stats, scrollY = window.scrollY;
    var h = '<div class="a-h"><h1>Панель премии</h1>' +
      '<span class="pill ' + (D.votingOpen ? "approved" : "rejected") + '">' + (D.votingOpen ? "голосование открыто" : "голосование закрыто") + "</span>" +
      '<span class="pill new">' + (D.stage === 2 ? "2 этап · финал" : "1 этап") + "</span></div>" +
      '<div class="statrow">' +
      '<div class="stat"><b>' + st.users + "</b>пользователей" + (D.byVia.length ? '<br><small>' + D.byVia.map(function (v) { return esc(VIA[v.via] || v.via) + ": " + v.c; }).join(" · ") + "</small>" : "") + "</div>" +
      '<div class="stat"><b>' + st.voters + "</b>проголосовали</div>" +
      '<div class="stat"><b>' + st.votes + "</b>голосов в " + D.stage + " этапе<br><small>жюри: " + st.jury + "</small></div>" +
      '<div class="stat"><b>' + st.newSuggestions + "</b>новых заявок</div></div>" +
      '<div class="tabs" role="tablist">' +
      tabBtn("noms", "Номинации и голоса") + tabBtn("sugg", "Предложения" + (st.newSuggestions ? " (" + st.newSuggestions + ")" : "")) +
      tabBtn("stats", "Статистика") + tabBtn("stage", "Этапы и итоги") + tabBtn("jury", "Жюри и админы") + tabBtn("fraud", "Проверка голосов") + tabBtn("spons", "Спонсоры") + tabBtn("site", "Сайт") + tabBtn("set", "Настройки") + tabBtn("log", "Журнал") + "</div><div id='pane'></div>";
    app.innerHTML = h;
    ({ noms: renderNoms, stats: renderStats, log: renderLog, sugg: renderSugg, stage: renderStage, jury: renderJury, fraud: renderFraud, spons: renderSpons, site: renderSite, set: renderSet })[tab]();
    $$(".tabs button").forEach(function (b) { b.onclick = function () { tab = b.getAttribute("data-tab"); render(); }; });
    window.scrollTo(0, scrollY);
  }
  function pl(n, a, b, c) { var m = n % 10, h = n % 100; return n + " " + (m === 1 && h !== 11 ? a : (m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c)); }
  var VIA = { telegram: "Telegram", google: "Google", twitch: "Twitch", email: "почта", dev: "тест" };
  function tabBtn(id, t) { return '<button type="button" role="tab" data-tab="' + id + '" aria-selected="' + (tab === id) + '">' + t + "</button>"; }

  function mini(x) {
    var f = x.img ? { img: x.img, imgType: x.imgType } : D.defaultFig;
    if (f.imgType === "logo") return '<img class="mini logo" src="' + esc(f.img) + '" alt="">';
    if (f.imgType !== "skin") return '<img class="mini portrait" src="' + esc(f.img) + '" alt="">';
    return '<canvas class="mini" data-skin="' + esc(f.img) + '"></canvas>';
  }
  function paint() { $$("canvas[data-skin]").forEach(function (c) { Skin.draw(c, c.getAttribute("data-skin"), 4, "bust"); c.style.width = "34px"; c.style.height = "34px"; }); }

  // ---------- номинации ----------
  function groupOptions(sel) { return D.groups.map(function (g) { return '<option value="' + g.id + '"' + (g.id === sel ? " selected" : "") + ">" + esc(g.title) + "</option>"; }).join(""); }
  // наградные кубки (картинки) + пиксельные иконки — чтобы кубок всегда можно было вернуть одним кликом
  var AWARDS = ["n-king", "n-queen", "n-spear", "n-server", "n-tiktok", "n-soul", "n-aura", "n-mace", "n-event", "n-video", "n-actor", "n-dev", "n-kid", "n-trap", "n-audience", "n-blade", "n-cart", "n-smp", "king", "queen", "aura", "soul", "tiktok", "server", "smp", "spear", "mace", "cart", "blade", "trap", "kid", "rage", "actor", "video", "event", "bucket"].map(function (k) { return "/noms/" + k + ".webp"; });
  function iconPicker(cur) {
    return '<div class="iconpick">' + AWARDS.concat(ICON_NAMES).map(function (n) {
      return '<button type="button" data-icon="' + n + '" aria-pressed="' + (n === cur) + '" title="' + n + '">' + iconSVG(n, 28) + "</button>";
    }).join("") + "</div>";
  }

  function renderNoms() {
    var h = '<p class="muted">Номинанты отсортированы по голосам. Голоса видишь только ты — на сайте их нет. «Колонки» — сколько карточек в ряд в группе.</p>' +
      '<div class="box" style="margin-bottom:14px"><b>Скины.</b> <span class="muted">Впиши номинанту «ник MC» и нажми «Скин по нику» — скин скачается с серверов Minecraft (только лицензионные ники). Или загрузи PNG 64×64 кнопкой «Фото».</span>' +
      '<div class="row" style="margin-top:8px"><button class="btn btn-main btn-sm" type="button" data-do="skinsAll">Подтянуть скины всем без картинки</button></div></div>';
    D.groups.forEach(function (g) {
      h += '<div class="grp-h" data-g="' + g.id + '"><input class="g-title" value="' + esc(g.title) + '" aria-label="Название группы">' +
        '<select class="g-layout" aria-label="Вид"><option value="grid"' + (g.layout !== "carousel" ? " selected" : "") + '>сеткой</option><option value="carousel"' + (g.layout === "carousel" ? " selected" : "") + '>в «Больше номинаций»</option></select>' +
        '<span class="lbl">колонок:</span><select class="g-cols" aria-label="Колонок в ряд">' + [1, 2, 3, 4].map(function (c) { return "<option" + (c === g.cols ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select>" +
        '<button class="btn btn-sm" type="button" data-do="saveGroup">Сохранить группу</button>' +
        (g.nominations.length ? "" : '<button class="btn btn-sm btn-red" type="button" data-do="delGroup">Удалить группу</button>') + "</div>";
      h += '<div class="nm-list" data-gl="' + g.id + '">';
      g.nominations.forEach(function (n) { h += nomBlock(n); });
      h += "</div>";
      h += '<details class="nm"><summary><b style="font-size:17px">+ Новая номинация в «' + esc(g.title) + '»</b></summary><div class="nm-in">' +
        '<div class="row" data-g="' + g.id + '"><div><label>Название</label><input class="nn-title" maxlength="64"></div>' +
        '<div><label>Иконка</label><select class="nn-icon">' + ICON_NAMES.map(function (i) { return "<option>" + i + "</option>"; }).join("") + "</select></div>" +
        '<button class="btn btn-main" type="button" data-do="addNom">Создать</button></div></div></details>';
    });
    h += '<div class="box" style="margin-top:28px"><div class="row"><div><label>Новая группа номинаций</label><input id="newGroup" maxlength="64" placeholder="например, Мемные номинации"></div>' +
      '<button class="btn" type="button" data-do="addGroup">Добавить группу</button></div></div>';
    $("#pane").innerHTML = h;
    paint();
    $$(".ord canvas[data-skin]").forEach(function (c) { c.style.width = "26px"; c.style.height = "26px"; });
    $$(".nm-list").forEach(function (l) { sortable(l, "details.nm[data-n]", ".drag", function (ids) { saveOrder("nominations", ids, "Порядок номинаций сохранён"); }); });
    $$(".ord").forEach(function (l) { sortable(l, ".ord-i", ".ord-i", function (ids) { openNoms[l.getAttribute("data-ord")] = true; saveOrder("nominees", ids, "Порядок на сайте сохранён"); }); });
    $$("details.nm[data-n]").forEach(function (d) { d.addEventListener("toggle", function () { openNoms[d.getAttribute("data-n")] = d.open; }); });
  }

  function nomBlock(n) {
    var nees = n.nominees.slice().sort(function (a, b) { return b.score - a.score || b.votes - a.votes; });
    var rows = nees.map(function (x, i) {
      return '<tr data-x="' + x.id + '"' + (i === 0 && x.score ? ' class="lead1"' : "") + (D.stage === 2 && !x.finalist ? ' style="opacity:.45"' : "") + "><td>" + mini(x) + "</td>" +
        '<td><input class="x-name" value="' + esc(x.name) + '" maxlength="64" aria-label="Имя"></td>' +
        '<td class="hide-m"><input class="x-mc" value="' + esc(x.mc) + '" maxlength="32" placeholder="ник MC" aria-label="Ник в Minecraft"></td>' +
        '<td class="hide-m"><input class="x-yt" value="' + esc(x.yt) + '" maxlength="300" placeholder="Ссылка (YouTube, TikTok…)" aria-label="Ссылка"></td>' +
        '<td><div class="vbar" title="Зрители: ' + x.votes + ', жюри: ' + x.jury + '"><i style="width:' + Math.min(100, x.score) + '%"></i><span>' + x.score + "%</span></div>" +
        '<small class="muted">👥 ' + x.votes + " · ⚖ " + x.jury + "</small></td>" +
        '<td><label class="check" style="margin:0!important" title="Финалист (2 этап)"><input type="checkbox" data-fin="' + x.id + '"' + (x.finalist ? " checked" : "") + "> финал</label></td>" +
        '<td><div class="acts"><button class="btn btn-main" type="button" data-do="saveX">Сохр.</button>' +
        '<label class="btn" title="Скин PNG 64×64 или портрет">Фото<input type="file" accept="image/png,image/jpeg,image/webp" data-do="imgX" hidden></label>' +
        '<button class="btn" type="button" data-do="skinX" title="Скачать скин с серверов Minecraft по нику (из поля «ник MC», иначе по имени)">Скин по нику</button>' +
        (x.img ? '<button class="btn" type="button" data-do="noImgX" title="Вернуть скин по умолчанию">✕ фото</button>' : "") +
        '<button class="btn btn-red" type="button" data-do="delX" aria-label="Удалить">✕</button></div></td></tr>';
    }).join("");
    return '<details class="nm" data-n="' + n.id + '"' + (openNoms[n.id] ? " open" : "") + "><summary>" +
      '<span class="drag" title="Перетащи, чтобы поменять порядок номинаций" aria-hidden="true">⠿</span>' +
      '<span class="nm-mv"><button type="button" class="mv" data-mvn="-1" aria-label="Выше">▲</button><button type="button" class="mv" data-mvn="1" aria-label="Ниже">▼</button></span>' +
      '<div class="slot">' + iconSVG(n.icon, 34) + "</div><b>" + esc(n.title) + "</b><span>" + pl(n.nominees.length, "номинант", "номинанта", "номинантов") + " · " + pl(n.totalVotes, "голос", "голоса", "голосов") + "</span></summary>" +
      '<div class="nm-in"><div class="scroll"><table><thead><tr><th></th><th>Номинант</th><th class="hide-m">Ник MC</th><th class="hide-m">Ссылка</th><th>Итог</th><th>2 этап</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="muted">Пока никого</td></tr>') + "</tbody></table></div>" +
      (n.nominees.length > 1 ? '<div class="sub-h">Порядок на сайте</div><p class="muted" style="margin:0 0 8px;font-size:13px">Перетащи карточки или жми стрелки. На сайте номинанты без картинки и с круглыми логотипами всё равно встают в конец.</p>' +
        '<div class="ord" data-ord="' + n.id + '">' + n.nominees.map(function (x) {
          return '<div class="ord-i" data-id="' + x.id + '"><button type="button" class="mv" data-mvx="-1" aria-label="Левее">◀</button>' + mini(x) + "<span>" + esc(x.name) + '</span><button type="button" class="mv" data-mvx="1" aria-label="Правее">▶</button></div>';
        }).join("") + "</div>" : "") +
      (n.nominees.length ? '<div class="sub-h">Перенести номинанта в другую номинацию</div><div class="row mv-x"><div><label>Кого</label><select class="mv-who">' +
        n.nominees.map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + " — " + pl(x.votes, "голос", "голоса", "голосов") + "</option>"; }).join("") + "</select></div>" +
        '<div><label>Куда</label><select class="mv-to"><option value="">— выбери —</option>' + D.groups.map(function (g) {
          return '<optgroup label="' + esc(g.title) + '">' + g.nominations.filter(function (o) { return o.id !== n.id; }).map(function (o) { return '<option value="' + o.id + '">' + esc(o.title) + "</option>"; }).join("") + "</optgroup>";
        }).join("") + "</select></div>" + '<button class="btn" type="button" data-do="moveX">Перенести</button></div>' : "") +
      '<div class="sub-h">Добавить номинанта</div><div class="row add-x"><div><label>Имя на сайте</label><input class="a-name" maxlength="64"></div>' +
      '<div><label>Ник в Minecraft</label><input class="a-mc" maxlength="32"></div><div><label>Ссылка (YouTube, TikTok…)</label><input class="a-yt" maxlength="300"></div>' +
      '<button class="btn btn-gold" type="button" data-do="addX">Добавить</button></div>' +
      '<div class="sub-h">Настройки номинации</div><div class="row"><div><label>Название</label><input class="n-title" value="' + esc(n.title) + '" maxlength="64"></div>' +
      '<div><label>Группа</label><select class="n-group">' + groupOptions(groupOf(n.id)) + "</select></div></div>" +
      '<label style="display:block;margin:10px 0 4px;font:400 15px var(--px);color:var(--muted)">Подпись (видна в окне голосования)</label><input class="n-descr" value="' + esc(n.descr) + '" maxlength="200">' +
      '<label style="display:block;margin:10px 0 4px;font:400 15px var(--px);color:var(--muted)">Иконка</label>' +
      '<div class="row" style="align-items:center;margin-bottom:8px">' + (/[\/.]/.test(n.icon || "") ? '<img src="' + esc(n.icon) + '" alt="" style="width:72px;height:72px;object-fit:contain">' : "") +
      '<label class="btn btn-sm btn-gold">Загрузить свою иконку-награду<input type="file" accept="image/png,image/webp,image/jpeg" data-do="nomIcon" hidden></label>' +
      '<span class="muted" style="font-size:13px">PNG/WebP с прозрачным фоном. Или выбери пиксельную ниже и нажми «Сохранить».</span></div>' + iconPicker(n.icon) +
      '<div class="row" style="margin-top:12px"><button class="btn btn-main" type="button" data-do="saveNom">Сохранить номинацию</button>' +
      '<button class="btn btn-red" type="button" data-do="delNom">Удалить номинацию</button></div></div></details>';
  }
  function groupOf(nid) { var r = 0; D.groups.forEach(function (g) { g.nominations.forEach(function (n) { if (n.id === nid) r = g.id; }); }); return r; }

  // ---------- этапы и итоги ----------
  function renderStage() {
    var S2 = D.site;
    $("#pane").innerHTML =
      '<div class="box"><div class="sub-h" style="margin-top:0">Этап голосования: ' + (D.stage === 2 ? "2 — финал" : "1 — все номинанты") + "</div>" +
      '<p class="muted">В финал проходят двое лучших в каждой номинации (по итогу с учётом жюри). После перехода голосование идёт заново, голоса первого этапа сохраняются. Финалистов можно поправить галочками «финал» во вкладке «Номинации».</p>' +
      (D.stage === 1 ? '<button class="btn btn-gold" type="button" data-do="toFinal">Перейти в финал (выбрать двоих лучших)</button>'
        : '<div class="row"><button class="btn" type="button" data-do="toStage1">Вернуться к 1 этапу</button><button class="btn" type="button" data-do="reFinal">Пересчитать финалистов по 1 этапу</button></div>') + "</div>" +
      '<div class="box"><div class="sub-h" style="margin-top:0">Жюри</div><p class="muted">Итог = голоса зрителей × (100 − вес жюри)% + голоса жюри × вес жюри%. Сейчас жюри: ' + D.stats.jury + " чел. Если жюри не голосовало — считаются только зрители.</p>" +
      '<div class="row" style="align-items:flex-end"><div style="max-width:200px"><label>Вес жюри, %</label><input type="number" min="0" max="100" id="jw" value="' + S2.jury_weight + '"></div>' +
      '<button class="btn btn-main" type="button" data-do="saveJw">Сохранить</button></div></div>' +
      '<div class="box"><div class="sub-h" style="margin-top:0">Победители на сайте</div><p class="muted">Когда включено, на главной появляется блок «Победители MineSlay» — по одному лучшему в каждой номинации' + (D.stage === 2 ? " (из финалистов)" : "") + ".</p>" +
      '<label class="check"><input type="checkbox" id="resPub"' + (S2.results_public ? " checked" : "") + "> Показать победителей</label></div>" +
      '<div class="box"><div class="sub-h" style="margin-top:0">Голосование</div><p class="muted">Когда закрыто — на сайте висит плашка, голосовать нельзя.</p>' +
      '<button class="btn ' + (D.votingOpen ? "btn-red" : "btn-gold") + '" type="button" data-do="toggleVote">' + (D.votingOpen ? "Закрыть голосование" : "Открыть голосование") + "</button>" +
      ' <a class="btn btn-main" href="/api/admin/export.xlsx">Скачать итоги в Excel</a></div>';
    $("#resPub").addEventListener("change", function () { act("POST", "/api/admin/site", { results_public: this.checked }, this.checked ? "Победители показаны на сайте" : "Победители скрыты"); });
  }

  // ---------- жюри ----------
  var juryQ = "";
  // ---------- проверка голосов ----------
  var fraudMin = 3;
  function renderFraud() {
    $("#pane").innerHTML = '<div class="box"><p class="muted" style="margin-top:0">Здесь аккаунты, которые голосовали с одного адреса. Это может быть накрутка, а может быть одна семья, общежитие или мобильный интернет (у операторов тысячи людей сидят за одним адресом) — смотри на имена, почты и время регистрации. ' +
      'Заблокированный аккаунт не может голосовать, а его голоса перестают считаться в итогах (не удаляются — блок можно снять).</p>' +
      '<div class="row" style="align-items:center"><span class="lbl">Показывать, если с одного адреса от</span><select id="fMin" style="width:auto!important;flex:none">' + [2, 3, 5, 10].map(function (n) { return "<option" + (n === fraudMin ? " selected" : "") + ">" + n + "</option>"; }).join("") + '</select><span class="lbl">аккаунтов</span></div></div>' +
      '<div id="fList"><p class="muted">Загрузка…</p></div>' +
      '<div class="box"><div class="sub-h" style="margin-top:0">Блокировки входа в админку</div><p class="muted">После 10 неверных паролей адрес навсегда теряет доступ к админке (сайт для него работает). Если заблокировали вас самих — снимите блок здесь с другого адреса или зайдите на самом ноуте по адресу http://localhost:3000/admin.</p><div id="banList"></div></div>' +
      '<div class="box"><div class="sub-h" style="margin-top:0">Резервные копии базы</div><p class="muted">Делаются сами раз в сутки, хранятся 14 последних (папка data/backups на сервере). В копии — все голоса и аккаунты; храни её как пароль.</p>' +
      '<div class="row"><button class="btn btn-main btn-sm" type="button" id="bkNow">Сделать копию сейчас</button></div><div id="bkList" style="margin-top:10px"></div></div>';
    $("#fMin").onchange = function () { fraudMin = Number(this.value); loadFraud(); };
    $("#bkNow").onclick = function () { api("POST", "/api/admin/backup", {}).then(function (r) { toast(r.ok ? "Копия сохранена" : (r.data.error || "Ошибка"), !r.ok); loadBk(); }); };
    loadFraud(); loadBk(); loadBans();
  }
  function loadBans() {
    api("GET", "/api/admin/bans").then(function (r) {
      var l = r.data || [];
      $("#banList").innerHTML = !l.length ? '<p class="muted" style="margin:0">Неудачных попыток входа нет.</p>' :
        '<div class="scroll"><table><thead><tr><th>Адрес</th><th>Ошибок</th><th>Последний логин</th><th>Когда</th><th></th></tr></thead><tbody>' +
        l.map(function (b) {
          return "<tr><td><b>" + esc(b.ip) + "</b>" + (b.banned ? ' <span class="chip" style="background:#7a1f1f">заблокирован</span>' : "") + "</td><td>" + b.fails + "</td><td>" + esc(b.last_login || "—") +
            "</td><td><small>" + (b.last_at ? new Date(b.last_at).toLocaleString("ru-RU") : "") + '</small></td><td><button class="btn btn-sm" type="button" data-unban="' + esc(b.ip) + '">Снять</button></td></tr>';
        }).join("") + "</tbody></table></div>";
      $$("[data-unban]", $("#banList")).forEach(function (bt) {
        bt.onclick = function () { api("DELETE", "/api/admin/bans/" + encodeURIComponent(bt.getAttribute("data-unban"))).then(function () { toast("Блок снят"); loadBans(); }); };
      });
    });
  }
  function loadFraud() {
    api("GET", "/api/admin/fraud?min=" + fraudMin).then(function (r) {
      if (!r.ok) return;
      var d = r.data, h = '<p class="muted">Заблокировано аккаунтов: ' + d.banned + " · новых за последний час: " + d.recent + "</p>";
      if (!d.groups.length) h += '<div class="box"><p class="muted" style="margin:0">Подозрительного не найдено: нет адресов, с которых голосовало ' + d.min + " и больше аккаунтов.</p></div>";
      d.groups.forEach(function (g, i) {
        h += '<div class="box" data-fg="' + i + '"><div class="row" style="align-items:center;justify-content:space-between"><b>Адрес №' + (i + 1) + ": " + pl(g.accounts, "аккаунт", "аккаунта", "аккаунтов") + ", " + pl(g.votes, "голос", "голоса", "голосов") + "</b>" +
          '<button class="btn btn-red btn-sm" type="button" data-do="banAll" data-banall="' + g.users.filter(function (u) { return !u.banned; }).map(function (u) { return u.id; }).join(",") + '">Заблокировать всех</button></div>' +
          '<div class="scroll"><table><thead><tr><th>Имя</th><th>Вход</th><th>Регистрация</th><th>Голосов</th><th></th></tr></thead><tbody>' +
          g.users.map(function (u) {
            return "<tr><td><b>" + esc(u.name) + "</b>" + (u.email ? "<br><small class='muted'>" + esc(u.email) + "</small>" : "") + "</td><td>" + esc(VIA[u.via] || u.via || "Telegram") + "</td><td><small>" + new Date(u.created_at).toLocaleString("ru-RU") + "</small></td><td>" + u.votes + "</td>" +
              '<td><label class="check" style="margin:0!important"><input type="checkbox" data-ban="' + u.id + '"' + (u.banned ? " checked" : "") + "> блок</label></td></tr>";
          }).join("") + "</tbody></table></div></div>";
      });
      $("#fList").innerHTML = h;
    });
  }
  function loadBk() {
    api("GET", "/api/admin/backups").then(function (r) {
      var l = r.data || [];
      $("#bkList").innerHTML = !l.length ? '<p class="muted">Копий пока нет.</p>' : l.map(function (b) {
        return '<div><a href="/api/admin/backup/' + encodeURIComponent(b.name) + '" download>' + esc(b.name) + "</a> <small class='muted'>" + Math.ceil(b.size / 1024) + " КБ</small></div>";
      }).join("");
    });
  }

  function ownerPanel() {
    if (!D.isOwner) return;
    var box = document.createElement("div"); box.className = "box"; box.id = "ownerBox"; box.style.boxShadow = "inset 0 0 0 3px var(--gold)";
    $("#pane").insertBefore(box, $("#pane").firstChild);
    api("GET", "/api/admin/owner").then(function (r) {
      if (!r.ok) { box.remove(); return; }
      var o = r.data;
      box.innerHTML = '<div class="sub-h" style="margin-top:0">👑 Панель владельца</div>' +
        '<p class="muted" style="margin-top:0">Видишь только ты (логин владельца). Отключённый админ не может войти, его открытая админка закрывается сразу.</p>' +
        '<table><thead><tr><th>Логин</th><th>Имя</th><th>Сейчас в админке</th><th>Вход</th></tr></thead><tbody>' + o.admins.map(function (a) {
          return "<tr><td><b>" + esc(a.login) + "</b></td><td>" + esc(a.title) + (a.owner ? " (ты)" : "") + "</td><td>" + a.online + "</td><td>" +
            (a.owner ? '<span class="pill approved">владелец</span>' : '<button class="btn btn-sm ' + (a.disabled ? "btn-gold" : "btn-red") + '" type="button" data-own="' + esc(a.login) + '" data-dis="' + (a.disabled ? 0 : 1) + '">' + (a.disabled ? "Включить вход" : "Отключить вход") + "</button>" + (a.disabled ? ' <span class="pill rejected">отключён</span>' : "")) + "</td></tr>";
        }).join("") + "</tbody></table>" +
        '<p style="margin:12px 0 6px">Админы через обычные аккаунты (галочка «админ» или почта в настройках): <b>' + (o.userAdminsOff ? "выключены" : "включены") + "</b>" +
        (o.userAdmins.length ? " · с галочкой: " + o.userAdmins.map(function (u) { return esc(u.name); }).join(", ") : "") + "</p>" +
        '<div class="row"><button class="btn btn-red btn-sm" type="button" id="ownKick">Выкинуть всех из админки, кроме меня (' + o.sessions + ")</button>" +
        '<button class="btn btn-sm" type="button" id="ownUA">' + (o.userAdminsOff ? "Разрешить админов через аккаунты" : "Запретить админов через аккаунты") + "</button></div>";
      $$("[data-own]", box).forEach(function (b) {
        b.onclick = function () {
          var dis = b.getAttribute("data-dis") === "1";
          if (dis && !confirm("Отключить вход в админку для " + b.getAttribute("data-own") + "? Его открытая админка закроется.")) return;
          api("POST", "/api/admin/owner/admin", { login: b.getAttribute("data-own"), disabled: dis }).then(function (x) { toast(x.ok ? (dis ? "Вход отключён" : "Вход включён") : (x.data.error || "Ошибка"), !x.ok); renderJury(); });
        };
      });
      $("#ownKick", box).onclick = function () {
        if (!confirm("Выкинуть из админки всех, кроме тебя, и снять галочки «админ» у аккаунтов?")) return;
        api("POST", "/api/admin/owner/kick", {}).then(function (x) { toast(x.ok ? "Выкинуто сессий: " + x.data.sessions + ", снято прав: " + x.data.users : "Ошибка", !x.ok); renderJury(); });
      };
      $("#ownUA", box).onclick = function () { api("POST", "/api/admin/owner/user-admins", { off: !o.userAdminsOff }).then(function () { renderJury(); }); };
    });
  }
  function renderJury() {
    setTimeout(ownerPanel, 0);
    $("#pane").innerHTML = '<p class="muted">Найди человека по имени, нику или почте и отметь его как жюри или админа. Его голоса будут считаться отдельно (вес — во вкладке «Этапы и итоги»). Человек должен хотя бы раз войти на сайт.</p>' +
      '<div class="row" style="margin-bottom:12px"><div><input id="jq" placeholder="Имя, ник или почта" value="' + esc(juryQ) + '"></div><button class="btn btn-main" type="button" id="jgo">Найти</button></div><div id="jlist" class="box scroll"><p class="muted">Загрузка…</p></div>';
    function find() {
      juryQ = $("#jq").value.trim();
      api("GET", "/api/admin/users?q=" + encodeURIComponent(juryQ)).then(function (r) {
        var list = r.data || [];
        $("#jlist").innerHTML = !list.length ? '<p class="muted">Никого не нашлось.</p>' : '<table><thead><tr><th>Имя</th><th>Вход</th><th>Голосов</th><th>Жюри</th><th>Админ</th></tr></thead><tbody>' +
          list.map(function (u) {
            return "<tr><td><b>" + esc(u.name) + "</b>" + (u.username ? " <small class='muted'>@" + esc(u.username) + "</small>" : "") + (u.email ? "<br><small class='muted'>" + esc(u.email) + "</small>" : "") + "</td><td>" + esc(VIA[u.via] || u.via || "Telegram") + "</td><td>" + u.votes + "</td>" +
              '<td><label class="check" style="margin:0!important"><input type="checkbox" data-jury="' + u.id + '"' + (u.jury ? " checked" : "") + "> жюри</label></td>" +
              '<td><label class="check" style="margin:0!important" title="' + (u.fixedAdmin ? "Админ по .env (ADMIN_EMAILS / ADMIN_TG_IDS)" : "") + '"><input type="checkbox" data-adm="' + u.id + '"' + (u.admin || u.fixedAdmin ? " checked" : "") + (u.fixedAdmin ? " disabled" : "") + "> админ</label></td></tr>";
          }).join("") + "</tbody></table>";
      });
    }
    $("#jgo").addEventListener("click", find);
    $("#jq").addEventListener("keydown", function (e) { if (e.key === "Enter") find(); });
    find();
  }

  // ---------- сайт: дата, ссылки, «О премии», розыгрыш ----------
  function localDT(iso) { if (!iso) return ""; var d = new Date(iso), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); }
  function renderSite() {
    var S2 = D.site, g = S2.giveaway || {};
    function inp(id, label, val, ph) { return '<div><label>' + label + '</label><input id="' + id + '" value="' + esc(val || "") + '" placeholder="' + esc(ph || "") + '"></div>'; }
    $("#pane").innerHTML =
      '<div class="box"><div class="sub-h" style="margin-top:0">Церемония</div><p class="muted">Дата показывается на первом экране, по ней идёт таймер «До начала премии» и кнопка «Напомнить о трансляции». Время — по твоему часовому поясу.</p>' +
      '<div class="row"><div><label>Дата и время</label><input type="datetime-local" id="evAt" value="' + localDT(S2.event_at) + '"></div>' + inp("evTitle", "Название в календаре", S2.event_title, "Церемония MineSlay") + inp("evStream", "Ссылка на трансляцию", S2.stream_url, "https://twitch.tv/…") + "</div></div>" +
      '<div class="box"><div class="sub-h" style="margin-top:0">Ссылки в шапке и подвале</div><div class="row">' +
      inp("lSup", "Поддержка (бот или чат)", S2.support_url, "https://t.me/…") + inp("lTg", "Telegram", S2.tg_url, "https://t.me/…") + inp("lVk", "ВКонтакте", S2.vk_url, "https://vk.com/…") + inp("lYt", "YouTube", S2.yt_url, "https://youtube.com/@…") + "</div></div>" +
      '<div class="box"><div class="sub-h" style="margin-top:0">Слайды «О премии»</div><div id="slides">' +
      (S2.about_slides || []).map(slideRow).join("") + '</div><button class="btn btn-sm" type="button" id="addSlide">+ слайд</button></div>' +
      '<div class="box"><div class="sub-h" style="margin-top:0">Розыгрыш</div>' +
      '<label class="check"><input type="checkbox" id="gwOn"' + (g.on ? " checked" : "") + "> Показывать розыгрыш на сайте</label>" +
      '<div class="row">' + inp("gwTitle", "Заголовок", g.title, "Выиграй приз от MineSlay") + inp("gwPrize", "Приз", g.prize, "например, лицензия Minecraft") + "</div>" +
      '<label style="display:block;margin:10px 0 4px;font:400 15px var(--px);color:var(--muted)">Текст</label><textarea id="gwText" rows="2">' + esc(g.text || "") + "</textarea>" +
      '<label style="display:block;margin:12px 0 4px;font:400 15px var(--px);color:var(--muted)">Условия участия — перейти по ссылке спонсора</label>' +
      '<div class="row" style="gap:6px 16px">' + (D.sponsorsFull || []).map(function (sp) {
        return '<label class="check" style="margin:0!important"><input type="checkbox" class="gw-task" value="' + sp.id + '"' + ((g.tasks || []).indexOf(sp.id) >= 0 ? " checked" : "") + "> " + esc(sp.name) + "</label>";
      }).join("") + "</div>" +
      '<p class="muted" style="font-size:13px;margin:6px 0 0">Сайт засчитывает переход по кнопке: проверить подписку на YouTube или скачивание Kadro технически нельзя. Перед вручением приза проверьте подписки у победителя.</p>' +
      '<p class="muted" style="margin-top:10px">Участников: <b>' + S2.giveaway_count + "</b>" + (S2.giveaway_winner ? " · Победитель: <b style='color:var(--gold)'>" + esc(S2.giveaway_winner) + "</b>" +
        (S2.giveaway_winner_tg ? " · Telegram: <a href='https://t.me/" + esc(S2.giveaway_winner_tg) + "' target='_blank' rel='noopener'>@" + esc(S2.giveaway_winner_tg) + "</a> — проверь, что он есть в подписчиках/заявках каналов; если нет — «Сбросить победителя» и выбери заново" : " · ник в Telegram не указан (участвовал до проверки)") : "") + "</p>" +
      '<div class="row"><button class="btn btn-gold btn-sm" type="button" data-do="gwDraw">Выбрать победителя случайно</button>' +
      (S2.giveaway_winner ? '<button class="btn btn-sm" type="button" data-do="gwReset">Сбросить победителя</button>' : "") + "</div></div>" +
      '<button class="btn btn-main" type="button" data-do="saveSite" style="position:sticky;bottom:12px">Сохранить всё на этой вкладке</button>';
    $("#addSlide").addEventListener("click", function () { $("#slides").insertAdjacentHTML("beforeend", slideRow({ title: "", text: "" })); });
  }
  function slideRow(x) {
    return '<div class="row slide" style="margin-bottom:10px;align-items:flex-start"><div style="flex:1"><input class="s-t" placeholder="Заголовок" value="' + esc(x.title) + '"></div>' +
      '<div style="flex:3"><textarea class="s-x" rows="2" placeholder="Текст">' + esc(x.text) + '</textarea></div><button class="btn btn-red btn-sm" type="button" data-do="delSlide" aria-label="Удалить слайд">✕</button></div>';
  }

  // ---------- предложения ----------
  var sgQuery = "";
  var NICK_OK = /^[A-Za-z0-9_]{3,16}$/;
  function nk(x) { return String(x || "").trim().toLowerCase().replace(/ё/g, "е"); }
  // все номинанты: ник/имя -> где стоят
  function nomineeIndex() {
    var idx = {};
    D.groups.forEach(function (g) { g.nominations.forEach(function (n) { n.nominees.forEach(function (x) {
      var it = { nom: n.title, nomId: n.id, name: x.name, mc: x.mc, img: !!x.img };
      [nk(x.mc), nk(x.name)].forEach(function (k) { if (k && (idx[k] || (idx[k] = [])).indexOf(it) < 0) idx[k].push(it); });
    }); }); });
    return idx;
  }
  function renderSugg() {
    var dups = 0, idx = nomineeIndex(), seen = {};
    D.suggestions.forEach(function (s) {
      if (s.status !== "new") return;
      var k = s.nomination_id + "|" + nk(s.mc || s.name);
      if (seen[k] || (idx[nk(s.mc || s.name)] || []).some(function (it) { return it.nomId === s.nomination_id; })) dups++;
      seen[k] = 1;
    });
    var h = '<div class="row sg-top"><button class="btn btn-sm ' + (sgFilter === "new" ? "btn-main" : "") + '" type="button" data-f="new">Новые</button>' +
      '<button class="btn btn-sm ' + (sgFilter === "all" ? "btn-main" : "") + '" type="button" data-f="all">Все</button>' +
      '<input id="sgQ" type="search" placeholder="Проверить ник: есть ли уже в номинациях" value="' + esc(sgQuery) + '" autocomplete="off" spellcheck="false">' +
      (dups ? '<button class="btn btn-sm btn-gold" type="button" data-do="dedupe">Убрать повторы (' + dups + ")</button>" : "") +
      (D.suggestBans ? '<button class="btn btn-sm" type="button" data-do="unbanIps" title="Снять запрет заявок со всех заблокированных адресов">Блок по адресам: ' + D.suggestBans + " · снять</button>" : "") +
      '</div><p class="muted" style="margin:0 0 10px;font-size:13px">«Бан» — аккаунт больше не голосует и не шлёт заявки, все его новые заявки удаляются. «+ фото» и «+ скин» сразу добавляют номинанта с картинкой.</p>' +
      '<div id="sgFound"></div><div id="sgList"></div>';
    $("#pane").innerHTML = h;
    $$("[data-f]").forEach(function (b) { b.onclick = function () { sgFilter = b.getAttribute("data-f"); renderSugg(); }; });
    $("#sgQ").oninput = function () { sgQuery = this.value; sgList(idx); };
    sgList(idx);
  }
  function sgList(idx) {
    var qq = nk(sgQuery);
    // что уже есть в номинациях по нику из поиска
    var f = "";
    if (qq.length >= 2) {
      var hits = [], keys = Object.keys(idx);
      keys.forEach(function (k) { if (k.indexOf(qq) >= 0) idx[k].forEach(function (it) { if (hits.indexOf(it) < 0) hits.push(it); }); });
      f = '<div class="box sg-found">' + (hits.length ? "<b>Уже в номинациях:</b> " + hits.slice(0, 30).map(function (it) {
        return "<span class='sg-hit'>" + esc(it.mc || it.name) + (it.mc && nk(it.mc) !== nk(it.name) ? " <small class='muted'>(" + esc(it.name) + ")</small>" : "") + " → " + esc(it.nom) + (it.img ? "" : " <small class='muted'>без фото</small>") + "</span>";
      }).join("") : "✅ В номинациях такого ника нет") + "</div>";
    }
    $("#sgFound").innerHTML = f;
    var cnt = {};
    D.suggestions.forEach(function (s) { if (s.status === "new") { var k = nk(s.mc || s.name); cnt[k] = (cnt[k] || 0) + 1; } });
    var list = D.suggestions.filter(function (s) {
      if (sgFilter !== "all" && s.status !== "new") return false;
      return !qq || nk(s.mc).indexOf(qq) >= 0 || nk(s.name).indexOf(qq) >= 0 || nk(s.user_name).indexOf(qq) >= 0;
    });
    var h = "";
    if (!list.length) h = '<p class="muted">' + (qq ? "Заявок с таким ником нет." : "Заявок нет.") + "</p>";
    else h = '<div class="box scroll"><table class="sg-tbl"><thead><tr><th>Номинация</th><th>Ник MC</th><th>Ссылка</th><th class="hide-m">Комментарий</th><th class="hide-m">От кого</th><th>Статус</th><th></th></tr></thead><tbody>' +
      list.map(function (s) {
        var d = new Date(s.created_at), key = nk(s.mc || s.name), where = idx[key] || [];
        var here = where.some(function (it) { return it.nomId === s.nomination_id; });
        var other = where.filter(function (it) { return it.nomId !== s.nomination_id; }).map(function (it) { return it.nom; });
        var marks = (here ? '<br><span class="pill rejected sg-dup">уже в этой номинации</span>' : "") +
          (other.length ? "<br><small class='muted'>есть в: " + esc(other.slice(0, 3).join(", ")) + (other.length > 3 ? " и ещё " + (other.length - 3) : "") + "</small>" : "") +
          (s.status === "new" && cnt[key] > 1 ? "<br><small class='sg-warn'>таких заявок: " + cnt[key] + "</small>" : "");
        var from = esc(s.user_name || "—") + (s.user_username ? " <small class='muted'>@" + esc(s.user_username) + "</small>" : "") + (s.user_via ? "<br><small class='muted'>" + esc(VIA[s.user_via] || s.user_via) + "</small>" : "") +
          (s.user_banned ? " <span class='pill rejected'>бан</span>" : "") +
          (s.same_ip > 1 || s.ip_accounts > 1 ? "<br><small class='sg-warn'>с его адреса: " + s.same_ip + " " + (s.same_ip === 1 ? "заявка" : "заявок") + (s.ip_accounts > 1 ? ", аккаунтов " + s.ip_accounts : "") + "</small>" : "") +
          (s.ip_banned ? "<br><small class='muted'>адрес заблокирован</small>" : "");
        var acts = s.status === "new" ?
          '<button class="btn btn-gold" type="button" data-do="okS">Добавить</button>' +
          '<label class="btn" title="Добавить номинанта сразу со своей картинкой">+ фото<input type="file" accept="image/*" data-do="okSImg" hidden></label>' +
          (NICK_OK.test(s.mc || s.name) ? '<button class="btn" type="button" data-do="okSSkin" title="Добавить и скачать скин по нику ' + esc(s.mc || s.name) + '">+ скин</button>' : "") +
          '<button class="btn" type="button" data-do="noS">Отклонить</button>' +
          (s.user_id && !s.user_banned ? '<button class="btn btn-red" type="button" data-do="banS" title="Забанить автора и удалить все его новые заявки">Бан</button>' : "") : "";
        return '<tr data-s="' + s.id + '"><td>' + esc(s.nomination || "—") + '<br><small class="muted">' + d.toLocaleDateString("ru") + " " + d.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }) + "</small></td><td><b>" + esc(s.mc || s.name) + "</b>" + (s.mc && s.name && nk(s.mc) !== nk(s.name) ? "<br><small class='muted'>" + esc(s.name) + "</small>" : "") + marks + "</td>" +
          "<td>" + (s.yt ? '<a class="yt" href="' + esc(s.yt) + '" target="_blank" rel="noopener">' + esc(s.yt.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)) + "</a>" : "—") + "</td>" +
          '<td class="hide-m">' + esc(s.comment) + '</td><td class="hide-m">' + from + "</td>" +
          '<td><span class="pill ' + s.status + '">' + ({ "new": "новая", approved: "добавлен", rejected: "отклонена" })[s.status] + "</span></td>" +
          '<td><div class="acts">' + acts + '<button class="btn btn-red" type="button" data-do="delS" aria-label="Удалить заявку">✕</button></div></td></tr>';
      }).join("") + "</tbody></table></div>";
    $("#sgList").innerHTML = h;
  }

  // ---------- спонсоры ----------
  function renderSpons() {
    var h = '<p class="muted">«Обязательная подписка» проверяется только для Telegram-каналов: укажи @username канала и добавь своего бота в администраторы этого канала. Для YouTube проверить подписку нельзя — там просто ссылка.</p>' +
      '<button class="btn btn-sm" type="button" data-do="checkBot" style="margin-bottom:12px">Проверить бота в каналах</button><div id="botres"></div>';
    D.sponsorsFull.forEach(function (s) {
      if (s.locked) h += '<div class="box" style="display:flex;gap:12px;align-items:center"><img src="' + esc(s.imgUrl) + '" alt="" style="width:48px;height:48px;border-radius:8px"><div><b>🔒 ' + esc(s.name) + '</b><br><span class="muted" style="font-size:13px">Закреплён разработчиком сайта: название, логотип, ссылки и баннер из админки не меняются.</span></div></div>';
      else h += sponsorForm(s);
    });
    h += '<div class="sub-h">Новый спонсор</div>' + sponsorForm({ id: 0, name: "", descr: "", url: "", tg: "", check_sub: 0 });
    $("#pane").innerHTML = h;
  }
  function sponsorForm(s) {
    return '<div class="box" data-sp="' + s.id + '"><div class="row">' +
      '<div><label>Название</label><input class="sp-name" value="' + esc(s.name) + '" maxlength="40"></div>' +
      '<div><label>Ссылка (куда ведёт кнопка)</label><input class="sp-url" value="' + esc(s.url) + '" maxlength="300" placeholder="https://t.me/канал"></div>' +
      '<div><label>@канал для проверки</label><input class="sp-tg" value="' + esc(s.tg) + '" maxlength="64" placeholder="@канал"></div></div>' +
      '<div class="row" style="margin-top:8px"><div style="flex:3"><label>Описание</label><input class="sp-descr" value="' + esc(s.descr) + '" maxlength="200"></div>' +
      '<label class="check" style="margin:0 0 10px!important"><input type="checkbox" class="sp-check"' + (s.check_sub ? " checked" : "") + "> Обязательная подписка</label></div>" +
      '<div class="row" style="margin-top:8px;align-items:center">' + (s.id ? (s.imgUrl ? '<img src="' + esc(s.imgUrl) + '" alt="" style="width:56px;height:56px;object-fit:cover">' : "") +
        '<label class="btn btn-sm">' + (s.imgUrl ? "Заменить картинку" : "Картинка / логотип") + '<input type="file" accept="image/png,image/jpeg,image/webp" data-do="spImg" hidden></label>' +
        (s.imgUrl ? '<button class="btn btn-sm" type="button" data-do="spNoImg">✕ картинка</button>' : "") +
        (s.bannerUrl ? '<img src="' + esc(s.bannerUrl) + '" alt="" style="height:36px;width:auto">' : "") +
        '<label class="btn btn-sm">' + (s.bannerUrl ? "Заменить баннер в шапке" : "Баннер в шапку сайта") + '<input type="file" accept="image/png,image/jpeg,image/webp" data-do="spBanner" hidden></label>' +
        (s.bannerUrl ? '<button class="btn btn-sm" type="button" data-do="spNoBanner">✕ баннер</button>' : "") +
        '<button class="btn btn-main btn-sm" type="button" data-do="saveSp">Сохранить</button><button class="btn btn-red btn-sm" type="button" data-do="delSp">Удалить</button>' :
        '<button class="btn btn-gold btn-sm" type="button" data-do="addSp">Добавить спонсора</button>') + "</div></div>";
  }

  // ---------- настройки ----------
  function renderSet() {
    $("#pane").innerHTML =
      
      '<div class="box"><div class="sub-h" style="margin-top:0">Картинка по умолчанию</div><p class="muted">Показывается у всех номинантов без своего фото. Сейчас это фиолетовый силуэт «инкогнито». Можно заменить на рендер (PNG без фона) или файл скина 64×64.</p>' +
      '<div class="row" style="align-items:center"><div id="defFig" style="flex:none;min-width:0"></div><label class="btn">Загрузить<input type="file" accept="image/png,image/jpeg,image/webp" data-do="defFig" hidden></label></div></div>' +
      '<div class="box"><div class="sub-h" style="margin-top:0">Выгрузка</div><p class="muted">Все голоса по номинациям — файл CSV, открывается в Excel.</p><a class="btn" href="/api/admin/export.csv">Скачать голоса (CSV)</a></div>';
    var f = D.defaultFig, box = $("#defFig");
    if (f.imgType === "skin") { box.innerHTML = '<canvas style="width:64px;height:128px"></canvas>'; Skin.draw($("canvas", box), f.img, 4, "full"); }
    else box.innerHTML = '<img src="' + esc(f.img) + '" alt="" style="height:140px">';

  }

  // ---------- действия ----------
  // ---------- перетаскивание (мышь и палец) ----------
  function sortable(list, itemSel, handleSel, done) {
    function ids() { return $$(itemSel, list).filter(function (x) { return x.parentNode === list; }).map(function (x) { return Number(x.getAttribute(x.hasAttribute("data-n") ? "data-n" : "data-id")); }); }
    list.addEventListener("pointerdown", function (e) {
      if (e.button || e.target.closest("button,input,select,a,label")) return;
      var h = e.target.closest(handleSel), it = h && h.closest(itemSel);
      if (!it || it.parentNode !== list) return;
      e.preventDefault();
      var before = ids().join(), sx = e.clientX, sy = e.clientY, on = false;
      function mv(ev) {
        if (!on) { if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 6) return; on = true; it.classList.add("dragging"); }
        if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
        var el = document.elementFromPoint(ev.clientX, ev.clientY), over = el && el.closest(itemSel);
        if (!over || over === it || over.parentNode !== list) return;
        var r = over.getBoundingClientRect(), row = list.classList.contains("ord");
        var after = row ? (ev.clientY > r.bottom || (ev.clientY >= r.top && ev.clientX > r.left + r.width / 2)) : ev.clientY > r.top + r.height / 2;
        var ref = after ? over.nextSibling : over;
        if (ref !== it && ref !== it.nextSibling) list.insertBefore(it, ref);
      }
      function up() {
        window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
        it.classList.remove("dragging");
        if (ids().join() !== before) done(ids());
      }
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    });
  }
  function saveOrder(kind, ids, msg) { act("POST", "/api/admin/reorder", { kind: kind, ids: ids }, msg); }
  // стрелки: сдвиг на одну позицию
  app.addEventListener("click", function (e) {
    var dr = e.target.closest(".drag"); if (dr) { e.preventDefault(); return; }
    var b = e.target.closest("[data-mvn],[data-mvx]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var nom = b.hasAttribute("data-mvn"), it = b.closest(nom ? "details.nm[data-n]" : ".ord-i"), list = it.parentNode, step = Number(b.getAttribute(nom ? "data-mvn" : "data-mvx"));
    var sib = step < 0 ? it.previousElementSibling : it.nextElementSibling;
    if (!sib || !sib.matches(nom ? "details.nm[data-n]" : ".ord-i")) return;
    list.insertBefore(it, step < 0 ? sib : sib.nextSibling);
    var ids = $$(nom ? "details.nm[data-n]" : ".ord-i", list).map(function (x) { return Number(x.getAttribute(nom ? "data-n" : "data-id")); });
    if (!nom) openNoms[list.getAttribute("data-ord")] = true;
    saveOrder(nom ? "nominations" : "nominees", ids, nom ? "Порядок номинаций сохранён" : "Порядок на сайте сохранён");
  }, true);

  // ---------- статистика ----------
  function dayList(rows, n) {
    var m = {}; rows.forEach(function (r) { m[r.d] = r.c; });
    var out = [], t = Date.now() + 3 * 3600e3; // московский день
    for (var i = n - 1; i >= 0; i--) { var d = new Date(t - i * 86400e3).toISOString().slice(0, 10); out.push({ d: d, c: m[d] || 0 }); }
    return out;
  }
  function fmtD(d) { var p = d.split("-"); return p[2] + "." + p[1]; }
  function barChart(id, title, data, unit) {
    var W = Math.max(320, Math.min(900, (($("#pane") || {}).clientWidth || 720) - 40)), H = W < 500 ? 170 : 210, pl = 34, pb = 26, pt = 10, max = Math.max(1, Math.max.apply(null, data.map(function (x) { return x.c; })));
    var step = Math.pow(10, Math.floor(Math.log10(max))); if (max / step < 2) step /= 5; else if (max / step < 5) step /= 2; step = Math.max(1, Math.round(step));
    var top = Math.ceil(max / step) * step, bw = (W - pl) / data.length, y = function (v) { return pt + (H - pt - pb) * (1 - v / top); };
    var g = "";
    for (var v = 0; v <= top; v += step) g += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" class="ch-grid"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" class="ch-ax" text-anchor="end">' + v + "</text>";
    data.forEach(function (x, i) {
      var bx = pl + i * bw, w = Math.max(2, bw - 4), hgt = Math.max(0, y(0) - y(x.c)), r = Math.min(4, w / 2, hgt);
      if (x.c) g += '<path class="ch-bar" d="M' + (bx + 2) + "," + y(0) + "v" + -(hgt - r) + "q0," + -r + " " + r + "," + -r + "h" + (w - 2 * r) + "q" + r + ",0 " + r + "," + r + "v" + (hgt - r) + 'z"/>';
      g += '<rect class="ch-hit" x="' + bx + '" y="' + pt + '" width="' + bw + '" height="' + (H - pt - pb) + '" data-tip="' + fmtD(x.d) + ": " + pl2(x.c, unit) + '"/>';
      var k = Math.ceil(data.length / Math.max(4, Math.floor(W / 90))); if ((i % k === 0 && data.length - 1 - i >= k / 2) || i === data.length - 1) g += '<text x="' + (bx + bw / 2) + '" y="' + (H - 8) + '" class="ch-ax" text-anchor="middle">' + fmtD(x.d) + "</text>";
    });
    return '<div class="box ch" id="' + id + '"><div class="sub-h" style="margin-top:0">' + title + '</div><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(title) + '">' + g + "</svg></div>";
  }
  function pl2(n, u) { return u === "v" ? pl(n, "голос", "голоса", "голосов") : pl(n, "человек", "человека", "человек"); }
  function renderStats() {
    $("#pane").innerHTML = '<p class="muted">Загрузка…</p>';
    api("GET", "/api/admin/stats").then(function (r) {
      if (!r.ok) { $("#pane").innerHTML = '<p class="err">' + esc(r.data.error || "Ошибка") + "</p>"; return; }
      var s = r.data, vd = dayList(s.votes, 30), ud = dayList(s.users, 30), mx = Math.max(1, s.byNom.length ? s.byNom[0].c : 1);
      var h = '<div class="statrow">' +
        '<div class="stat"><b>' + s.last24.votes + "</b>голосов за сутки</div>" +
        '<div class="stat"><b>' + s.last24.users + "</b>новых за сутки</div>" +
        '<div class="stat"><b>' + String(s.avgPerVoter).replace(".", ",") + "</b>голосов на человека<br><small>из " + s.noms + " номинаций</small></div>" +
        '<div class="stat"><b>' + s.giveaway + "</b>в розыгрыше</div></div>" +
        '<div class="box"><div class="sub-h" style="margin-top:0">Переходы на Kadro</div><p style="margin:0">Всего: <b>' + s.promo.total + "</b> · за сутки: <b>" + s.promo.day + "</b></p>" +
        (s.promo.byPlace.length ? '<p class="muted" style="font-size:13px;margin:6px 0 0">' + s.promo.byPlace.map(function (x) {
          return esc({ vote: "окно голосования", voted: "«Голос отправлен»", banner: "большой баннер", giveaway: "розыгрыш", suggest: "предложка", popup: "всплывашка", sponsor: "спонсоры/партнёры/розыгрыш", footer: "подвал" }[x.p.replace(/-(qr|tg)$/, "")] || x.p) + (/-qr$/.test(x.p) ? " (QR)" : /-tg$/.test(x.p) ? " (ТГК)" : "") + ": " + x.c;
        }).join(" · ") + "</p>" : "") + "</div>" +
        barChart("chV", "Голоса по дням (30 дней, время МСК)", vd, "v") + barChart("chU", "Новые пользователи по дням", ud, "u") +
        '<div class="box"><div class="sub-h" style="margin-top:0">Голоса по номинациям · ' + (D.stage === 2 ? "финал" : "1 этап") + '</div><div class="hb-list">' +
        s.byNom.map(function (n) { return '<div class="hb-r" title="' + esc(n.t) + ": " + pl2(n.c, "v") + '"><span>' + esc(n.t) + '</span><i><b style="width:' + (n.c / mx * 100).toFixed(1) + '%"></b></i><em>' + n.c + "</em></div>"; }).join("") + "</div></div>" +
        '<details class="box"><summary style="cursor:pointer"><b>Таблицей по дням</b></summary><div class="scroll"><table><thead><tr><th>Дата</th><th>Новых</th><th>Голосов</th></tr></thead><tbody>' +
        vd.slice().reverse().map(function (x, i) { return "<tr><td>" + fmtD(x.d) + "</td><td>" + ud[ud.length - 1 - i].c + "</td><td>" + x.c + "</td></tr>"; }).join("") + "</tbody></table></div></details>" +
        '<div class="row"><a class="btn btn-main" href="/api/admin/export.xlsx">Скачать итоги в Excel</a><span class="muted" style="font-size:13px">Три листа: итоги по всем номинантам с местами, лидеры номинаций, активность по дням.</span></div>' +
        '<div class="ch-tip" id="chTip" hidden></div>';
      $("#pane").innerHTML = h;
      var tip = $("#chTip");
      $$(".ch-hit").forEach(function (el) {
        el.addEventListener("pointerenter", function () { tip.textContent = el.getAttribute("data-tip"); tip.hidden = false; el.classList.add("on"); });
        el.addEventListener("pointermove", function (e) { tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY - 34 + "px"; });
        el.addEventListener("pointerleave", function () { tip.hidden = true; el.classList.remove("on"); });
      });
    });
  }

  // ---------- журнал ----------
  var logWho = "";
  function renderLog() {
    var who = ["", "Тим", "Макс"].concat((D.adminLogins || []).filter(function (x) { return x !== "Тим" && x !== "Макс"; }));
    $("#pane").innerHTML = '<div class="row" style="align-items:center;margin-bottom:12px">' + who.map(function (w) {
      return '<button class="btn btn-sm' + (w === logWho ? " btn-main" : "") + '" type="button" data-logwho="' + esc(w) + '">' + (w ? esc(w) : "Все") + "</button>";
    }).join("") + '<span class="muted" style="font-size:13px">Последние 500 изменений. Просмотр ничего не записывает.</span></div><div id="logList"><p class="muted">Загрузка…</p></div>';
    $$("[data-logwho]").forEach(function (b) { b.onclick = function () { logWho = b.getAttribute("data-logwho"); renderLog(); }; });
    api("GET", "/api/admin/log" + (logWho ? "?who=" + encodeURIComponent(logWho) : "")).then(function (r) {
      var l = r.data || [];
      $("#logList").innerHTML = !l.length ? '<div class="box"><p class="muted" style="margin:0">Пока пусто — записи появятся после первых изменений.</p></div>' :
        '<div class="box scroll"><table class="log"><thead><tr><th>Когда</th><th>Кто</th><th>Что сделал</th></tr></thead><tbody>' + l.map(function (x) {
          return "<tr><td><small>" + new Date(x.at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + '</small></td><td><span class="pill ' + (x.who === "Тим" ? "approved" : x.who === "Макс" ? "new" : "") + '">' + esc(x.who) + "</span></td><td>" + esc(x.what) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    });
  }

  app.addEventListener("click", function (e) {
    var b = e.target.closest("[data-do]"); if (!b || b.tagName === "INPUT") return;
    var d = b.getAttribute("data-do");
    var tr = b.closest("[data-x]"), nm = b.closest("[data-n]"), gr = b.closest("[data-g]"), sp = b.closest("[data-sp]"), sg = b.closest("[data-s]");
    var xid = tr && tr.getAttribute("data-x"), nid = nm && nm.getAttribute("data-n"), gid = gr && gr.getAttribute("data-g");
    function v(sel, root) { var el = $(sel, root); return el ? el.value : ""; }
    if (d === "saveX") act("PATCH", "/api/admin/nominee/" + xid, { name: v(".x-name", tr), mc: v(".x-mc", tr), yt: v(".x-yt", tr) }, "Сохранено");
    if (d === "delX" && confirm("Удалить номинанта? Его голоса тоже удалятся.")) act("DELETE", "/api/admin/nominee/" + xid, undefined, "Удалён");
    if (d === "noImgX") act("DELETE", "/api/admin/nominee/" + xid + "/image", undefined, "Фото убрано");
    if (d === "skinX") {
      var mc = v(".x-mc", tr).trim(); b.disabled = true; b.textContent = "Качаю…";
      api("POST", "/api/admin/nominee/" + xid + "/skin", { nick: mc }).then(function (r) {
        b.disabled = false; b.textContent = "Скин по нику";
        if (!r.ok) return toast(r.data.error || "Не получилось", true);
        toast("Скин " + r.data.name + " поставлен"); load();
      });
    }
    if (d === "banAll") {
      var ids = b.getAttribute("data-banall").split(",").filter(Boolean).map(Number);
      if (!ids.length) return toast("Все уже заблокированы");
      if (confirm("Заблокировать " + ids.length + " акк.? Их голоса перестанут считаться.")) api("POST", "/api/admin/user/ban-many", { ids: ids }).then(function (r) { toast(r.ok ? "Заблокированы" : "Ошибка", !r.ok); loadFraud(); });
      return;
    }
    if (d === "skinsAll") {
      var useNames = confirm("Брать скины по полю «ник MC».\n\nОК — если ник не указан, пробовать имя номинанта как ник (может подтянуть скин чужого игрока с таким же ником — проверь потом глазами).\nОтмена — только по заполненному «ник MC».");
      b.disabled = true; b.textContent = "Качаю скины… это может занять минуту";
      api("POST", "/api/admin/skins/fetch-all", { useNames: useNames }).then(function (r) {
        b.disabled = false; b.textContent = "Подтянуть скины всем без картинки";
        if (!r.ok) return toast(r.data.error || "Не получилось", true);
        toast("Скины поставлены: " + r.data.done.length + (r.data.miss.length ? ", не нашлось: " + r.data.miss.length : ""));
        if (r.data.miss.length) alert("Не получилось:\n" + r.data.miss.slice(0, 40).join("\n"));
        load();
      });
    }
    if (d === "addX") {
      var box = b.closest(".add-x"), name = v(".a-name", box).trim();
      if (!name) return toast("Укажи имя", true);
      openNoms[nid] = true;
      act("POST", "/api/admin/nominee", { nominationId: Number(nid), name: name, mc: v(".a-mc", box), yt: v(".a-yt", box) }, "Номинант добавлен");
    }
    if (d === "moveX") {
      var mb = b.closest(".mv-x"), who = $(".mv-who", mb), to = $(".mv-to", mb);
      if (!to.value) return toast("Выбери, куда перенести", true);
      var wn = who.options[who.selectedIndex].text;
      if (!confirm("Перенести «" + wn.split(" — ")[0] + "» в «" + to.options[to.selectedIndex].text + "»?\n\nЕго голоса в этой номинации обнулятся — они были за другую номинацию.")) return;
      openNoms[to.value] = true;
      api("POST", "/api/admin/nominee/" + who.value + "/move", { nominationId: Number(to.value) }).then(function (r) {
        if (!r.ok) return toast(r.data.error || "Ошибка", true);
        toast("Перенесён" + (r.data.dropped ? ", сброшено голосов: " + r.data.dropped : "")); load();
      });
    }
    if (d === "saveNom") {
      var ic = $(".iconpick [aria-pressed=true]", nm);
      act("PATCH", "/api/admin/nomination/" + nid, { title: v(".n-title", nm), descr: v(".n-descr", nm), groupId: Number(v(".n-group", nm)), icon: ic ? ic.getAttribute("data-icon") : undefined }, "Номинация сохранена");
    }
    if (d === "delNom" && confirm("Удалить номинацию целиком вместе с номинантами и голосами?")) act("DELETE", "/api/admin/nomination/" + nid, undefined, "Номинация удалена");
    if (d === "addNom") {
      var t = v(".nn-title", gr).trim(); if (!t) return toast("Укажи название", true);
      act("POST", "/api/admin/nomination", { groupId: Number(gid), title: t, icon: v(".nn-icon", gr) }, "Номинация создана");
    }
    if (d === "saveGroup") act("PATCH", "/api/admin/group/" + gid, { title: v(".g-title", gr), cols: Number(v(".g-cols", gr)), layout: v(".g-layout", gr) }, "Группа сохранена");
    if (d === "delGroup" && confirm("Удалить пустую группу?")) act("DELETE", "/api/admin/group/" + gid, undefined, "Группа удалена");
    if (d === "addGroup") { var gt = v("#newGroup").trim(); if (!gt) return toast("Укажи название", true); act("POST", "/api/admin/group", { title: gt }, "Группа добавлена"); }
    if (d === "okS") act("POST", "/api/admin/suggestion/" + sg.getAttribute("data-s") + "/approve", {}, "Номинант добавлен в номинацию");
    if (d === "okSSkin") {
      b.disabled = true; b.textContent = "Качаю…";
      api("POST", "/api/admin/suggestion/" + sg.getAttribute("data-s") + "/approve", { skin: true }).then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = "+ скин"; return toast(r.data.error || "Ошибка", true); }
        toast(r.data.warn ? "Добавлен без скина: " + r.data.warn : "Добавлен со скином", !!r.data.warn); load();
      });
    }
    if (d === "banS") {
      var row = D.suggestions.filter(function (x) { return String(x.id) === sg.getAttribute("data-s"); })[0] || {};
      if (!confirm("Забанить «" + (row.user_name || "автора") + "»?\nАккаунт больше не сможет голосовать и слать заявки, все его новые заявки удалятся.")) return;
      var byIp = (row.same_ip > 1 || row.ip_accounts > 1) && confirm("С его адреса " + row.same_ip + " заявок" + (row.ip_accounts > 1 ? " от " + row.ip_accounts + " аккаунтов" : "") + ".\nЗакрыть заявки и с этого адреса тоже?\n(Голосовать с него можно будет. Если это мобильный интернет, под блок может попасть кто-то ещё — снять можно кнопкой «Блок по адресам».)");
      api("POST", "/api/admin/suggestion/" + sg.getAttribute("data-s") + "/ban", { ip: !!byIp }).then(function (r) {
        if (!r.ok) return toast(r.data.error || "Ошибка", true);
        toast("Забанен, убрано заявок: " + r.data.removed); load();
      });
    }
    if (d === "noS") act("POST", "/api/admin/suggestion/" + sg.getAttribute("data-s") + "/reject", {}, "Отклонено");
    if (d === "delS") act("DELETE", "/api/admin/suggestion/" + sg.getAttribute("data-s"), undefined, "Удалено");
    if (d === "dedupe" && confirm("Удалить повторные заявки?\nОдинаковый ник в одной номинации — останется самая ранняя заявка. Заявки на тех, кто уже есть в этой номинации, тоже удалятся.")) {
      api("POST", "/api/admin/suggestions/dedupe", {}).then(function (r) { if (!r.ok) return toast(r.data.error || "Ошибка", true); toast("Убрано повторов: " + r.data.removed); load(); });
    }
    if (d === "unbanIps" && confirm("Снять запрет заявок со всех заблокированных адресов? Забаненные аккаунты останутся забаненными.")) act("DELETE", "/api/admin/suggest-bans", undefined, "Блоки по адресам сняты");
    if (d === "saveSp" || d === "addSp") {
      var body = { name: v(".sp-name", sp), url: v(".sp-url", sp), tg: v(".sp-tg", sp), descr: v(".sp-descr", sp), check: $(".sp-check", sp).checked };
      if (!body.name.trim()) return toast("Укажи название", true);
      if (d === "saveSp") act("PATCH", "/api/admin/sponsor/" + sp.getAttribute("data-sp"), body, "Спонсор сохранён");
      else act("POST", "/api/admin/sponsor", body, "Спонсор добавлен");
    }
    if (d === "spNoBanner") act("DELETE", "/api/admin/sponsor/" + sp.getAttribute("data-sp") + "/banner", undefined, "Баннер убран");
    if (d === "spNoImg") act("DELETE", "/api/admin/sponsor/" + sp.getAttribute("data-sp") + "/image", undefined, "Картинка убрана");
    if (d === "delSp" && confirm("Удалить спонсора?")) act("DELETE", "/api/admin/sponsor/" + sp.getAttribute("data-sp"), undefined, "Удалён");
    if (d === "checkBot") {
      $("#botres").innerHTML = '<p class="muted">Проверяем…</p>';
      api("GET", "/api/admin/checkbot").then(function (r) {
        var x = r.data;
        $("#botres").innerHTML = '<div class="box">' + (!x.ok ? '<p class="err">' + esc(x.error) + "</p>" :
          "<p>Бот: <b>" + esc(x.bot) + "</b></p>" + (x.channels.length ? x.channels.map(function (c) {
            return "<p>" + (c.ok ? "✅" : "❌") + " " + esc(c.name) + " (" + esc(c.tg) + ") — " + (c.ok ? "бот админ, подписка проверяется" : "бот не админ: " + esc(c.status)) + "</p>";
          }).join("") : '<p class="muted">Ни у одного спонсора не указан @канал.</p>')) + "</div>";
      });
    }
    if (d === "toFinal" && confirm("Перейти в финал? В каждой номинации останутся двое лучших.")) act("POST", "/api/admin/stage", { stage: 2, auto: true }, "Финал начался");
    if (d === "reFinal" && confirm("Пересчитать финалистов по итогам 1 этапа? Ручные правки галочек сбросятся.")) act("POST", "/api/admin/stage", { stage: 2, auto: true }, "Финалисты пересчитаны");
    if (d === "toStage1" && confirm("Вернуть 1 этап? Голоса финала сохранятся, но показываться будут голоса 1 этапа.")) act("POST", "/api/admin/stage", { stage: 1 }, "Снова 1 этап");
    if (d === "saveJw") act("POST", "/api/admin/site", { jury_weight: Number($("#jw").value) }, "Вес жюри сохранён");
    if (d === "delSlide") b.closest(".slide").remove();
    if (d === "gwDraw" && confirm("Выбрать победителя розыгрыша случайно?")) act("POST", "/api/admin/giveaway/draw", {}, "Победитель выбран");
    if (d === "gwReset" && confirm("Сбросить победителя? Участники останутся.")) act("POST", "/api/admin/giveaway/reset", {}, "Победитель сброшен");
    if (d === "saveSite") {
      var at = $("#evAt").value;
      act("POST", "/api/admin/site", {
        event_at: at ? new Date(at).toISOString() : "", event_title: $("#evTitle").value, stream_url: $("#evStream").value,
        support_url: $("#lSup").value, tg_url: $("#lTg").value, vk_url: $("#lVk").value, yt_url: $("#lYt").value,
        about_slides: $$("#slides .slide").map(function (r) { return { title: $(".s-t", r).value, text: $(".s-x", r).value }; }),
        giveaway: { on: $("#gwOn").checked, title: $("#gwTitle").value, text: $("#gwText").value, prize: $("#gwPrize").value,
          tasks: $$(".gw-task").filter(function (c) { return c.checked; }).map(function (c) { return Number(c.value); }) }
      }, "Сохранено");
    }
    if (d === "toggleVote") act("POST", "/api/admin/settings", { votingOpen: !D.votingOpen }, D.votingOpen ? "Голосование закрыто" : "Голосование открыто");
  });
  // финалисты и жюри — сохраняются сразу
  app.addEventListener("change", function (e) {
    var f = e.target.getAttribute("data-fin"), j = e.target.getAttribute("data-jury");
    if (f) api("POST", "/api/admin/nominee/" + f + "/finalist", { finalist: e.target.checked }).then(function (r) { toast(r.ok ? (e.target.checked ? "Отмечен финалистом" : "Убран из финала") : "Ошибка", !r.ok); });
    var bn = e.target.getAttribute("data-ban");
    if (bn) { var bc = e.target; api("POST", "/api/admin/user/" + bn + "/ban", { banned: bc.checked }).then(function (r) { if (!r.ok) bc.checked = !bc.checked; toast(r.ok ? (bc.checked ? "Заблокирован — его голоса не считаются" : "Блок снят") : (r.data.error || "Ошибка"), !r.ok); }); }
    var ad = e.target.getAttribute("data-adm");
    if (ad) { var cb = e.target; if (cb.checked && !confirm("Дать этому человеку полный доступ к админке?")) { cb.checked = false; return; }
      api("POST", "/api/admin/user/" + ad + "/admin", { admin: cb.checked }).then(function (r) { if (!r.ok) cb.checked = !cb.checked; toast(r.ok ? (cb.checked ? "Теперь админ" : "Админка забрана") : (r.data.error || "Ошибка"), !r.ok); }); }
    if (j) api("POST", "/api/admin/user/" + j + "/jury", { jury: e.target.checked }).then(function (r) { toast(r.ok ? (e.target.checked ? "Добавлен в жюри" : "Убран из жюри") : "Ошибка", !r.ok); });
  });
  // выбор иконки
  app.addEventListener("click", function (e) {
    var b = e.target.closest(".iconpick button"); if (!b) return;
    $$("button", b.parentNode).forEach(function (o) { o.setAttribute("aria-pressed", o === b); });
  });
  // загрузка файлов
  app.addEventListener("change", function (e) {
    var inp = e.target; if (inp.type !== "file") return;
    var d = inp.getAttribute("data-do");
    fileData(inp).then(function (data) {
      if (d === "okSImg") act("POST", "/api/admin/suggestion/" + inp.closest("[data-s]").getAttribute("data-s") + "/approve", { img: data }, "Номинант добавлен с фото");
      if (d === "imgX") act("POST", "/api/admin/nominee/" + inp.closest("[data-x]").getAttribute("data-x") + "/image", { data: data }, "Фото загружено");
      if (d === "nomIcon") act("POST", "/api/admin/nomination/" + inp.closest("[data-n]").getAttribute("data-n") + "/icon", { data: data }, "Иконка номинации загружена");
      if (d === "spImg") act("POST", "/api/admin/sponsor/" + inp.closest("[data-sp]").getAttribute("data-sp") + "/image", { data: data }, "Картинка спонсора загружена");
      if (d === "spBanner") act("POST", "/api/admin/sponsor/" + inp.closest("[data-sp]").getAttribute("data-sp") + "/banner", { data: data }, "Баннер в шапке загружен");
      if (d === "defFig") act("POST", "/api/admin/default-figure", { data: data }, "Картинка обновлена");
    }).catch(function () {});
    inp.value = "";
  });

  load();
})();
