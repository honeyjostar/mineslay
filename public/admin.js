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
      if (r.status === 403) { $("#out").hidden = true; return loginView(); }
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
      tabBtn("stage", "Этапы и итоги") + tabBtn("jury", "Жюри и админы") + tabBtn("fraud", "Проверка голосов") + tabBtn("spons", "Спонсоры") + tabBtn("site", "Сайт") + tabBtn("set", "Настройки") + "</div><div id='pane'></div>";
    app.innerHTML = h;
    ({ noms: renderNoms, sugg: renderSugg, stage: renderStage, jury: renderJury, fraud: renderFraud, spons: renderSpons, site: renderSite, set: renderSet })[tab]();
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
  var AWARDS = ["king", "queen", "aura", "soul", "tiktok", "server", "smp", "spear", "mace", "cart", "blade", "trap", "kid", "rage", "actor", "video", "event", "bucket"].map(function (k) { return "/noms/" + k + ".webp"; });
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
      g.nominations.forEach(function (n) { h += nomBlock(n); });
      h += '<details class="nm"><summary><b style="font-size:17px">+ Новая номинация в «' + esc(g.title) + '»</b></summary><div class="nm-in">' +
        '<div class="row" data-g="' + g.id + '"><div><label>Название</label><input class="nn-title" maxlength="64"></div>' +
        '<div><label>Иконка</label><select class="nn-icon">' + ICON_NAMES.map(function (i) { return "<option>" + i + "</option>"; }).join("") + "</select></div>" +
        '<button class="btn btn-main" type="button" data-do="addNom">Создать</button></div></div></details>';
    });
    h += '<div class="box" style="margin-top:28px"><div class="row"><div><label>Новая группа номинаций</label><input id="newGroup" maxlength="64" placeholder="например, Мемные номинации"></div>' +
      '<button class="btn" type="button" data-do="addGroup">Добавить группу</button></div></div>';
    $("#pane").innerHTML = h;
    paint();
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
      '<div class="slot">' + iconSVG(n.icon, 34) + "</div><b>" + esc(n.title) + "</b><span>" + pl(n.nominees.length, "номинант", "номинанта", "номинантов") + " · " + pl(n.totalVotes, "голос", "голоса", "голосов") + "</span></summary>" +
      '<div class="nm-in"><div class="scroll"><table><thead><tr><th></th><th>Номинант</th><th class="hide-m">Ник MC</th><th class="hide-m">Ссылка</th><th>Итог</th><th>2 этап</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="7" class="muted">Пока никого</td></tr>') + "</tbody></table></div>" +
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
      ' <a class="btn" href="/api/admin/export.csv">Скачать итоги (CSV для Excel)</a></div>';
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

  function renderJury() {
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
      '<p class="muted" style="margin-top:10px">Участников: <b>' + S2.giveaway_count + "</b>" + (S2.giveaway_winner ? " · Победитель: <b style='color:var(--gold)'>" + esc(S2.giveaway_winner) + "</b>" : "") + "</p>" +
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
  function renderSugg() {
    var list = D.suggestions.filter(function (s) { return sgFilter === "all" || s.status === "new"; });
    var h = '<div class="row" style="margin-bottom:12px"><button class="btn btn-sm ' + (sgFilter === "new" ? "btn-main" : "") + '" type="button" data-f="new">Новые</button>' +
      '<button class="btn btn-sm ' + (sgFilter === "all" ? "btn-main" : "") + '" type="button" data-f="all">Все</button></div>';
    if (!list.length) h += '<p class="muted">Заявок нет.</p>';
    else h += '<div class="box scroll"><table><thead><tr><th>Номинация</th><th>Ник MC</th><th>Ссылка</th><th class="hide-m">Комментарий</th><th class="hide-m">От кого</th><th>Статус</th><th></th></tr></thead><tbody>' +
      list.map(function (s) {
        var d = new Date(s.created_at);
        return '<tr data-s="' + s.id + '"><td>' + esc(s.nomination || "—") + '<br><small class="muted">' + d.toLocaleDateString("ru") + "</small></td><td><b>" + esc(s.mc || s.name) + "</b></td>" +
          "<td>" + (s.yt ? '<a class="yt" href="' + esc(s.yt) + '" target="_blank" rel="noopener">' + esc(s.yt.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)) + "</a>" : "—") + "</td>" +
          '<td class="hide-m">' + esc(s.comment) + '</td><td class="hide-m">' + esc(s.user_name || "—") + (s.user_username ? " <small class='muted'>@" + esc(s.user_username) + "</small>" : "") + (s.user_via ? "<br><small class='muted'>" + esc(VIA[s.user_via] || s.user_via) + "</small>" : "") + "</td>" +
          '<td><span class="pill ' + s.status + '">' + ({ "new": "новая", approved: "добавлен", rejected: "отклонена" })[s.status] + "</span></td>" +
          '<td><div class="acts">' + (s.status === "new" ? '<button class="btn btn-gold" type="button" data-do="okS">Добавить</button><button class="btn" type="button" data-do="noS">Отклонить</button>' : "") +
          '<button class="btn btn-red" type="button" data-do="delS" aria-label="Удалить заявку">✕</button></div></td></tr>';
      }).join("") + "</tbody></table></div>";
    $("#pane").innerHTML = h;
    $$("[data-f]").forEach(function (b) { b.onclick = function () { sgFilter = b.getAttribute("data-f"); renderSugg(); }; });
  }

  // ---------- спонсоры ----------
  function renderSpons() {
    var h = '<p class="muted">«Обязательная подписка» проверяется только для Telegram-каналов: укажи @username канала и добавь своего бота в администраторы этого канала. Для YouTube проверить подписку нельзя — там просто ссылка.</p>' +
      '<button class="btn btn-sm" type="button" data-do="checkBot" style="margin-bottom:12px">Проверить бота в каналах</button><div id="botres"></div>';
    D.sponsorsFull.forEach(function (s) { h += sponsorForm(s); });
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
    if (d === "noS") act("POST", "/api/admin/suggestion/" + sg.getAttribute("data-s") + "/reject", {}, "Отклонено");
    if (d === "delS") act("DELETE", "/api/admin/suggestion/" + sg.getAttribute("data-s"), undefined, "Удалено");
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
        giveaway: { on: $("#gwOn").checked, title: $("#gwTitle").value, text: $("#gwText").value, prize: $("#gwPrize").value }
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
