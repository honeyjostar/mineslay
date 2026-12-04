// MineSlay — сервер премии.
// Node.js 22.13+ (встроенный SQLite), единственная зависимость — express.
"use strict";

const express = require("express");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

// ---------- Настройки из .env ----------
const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = process.env.BOT_TOKEN || "";            // токен бота от @BotFather
const BOT_USERNAME = (process.env.BOT_USERNAME || "").replace(/^@/, "");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";  // пароль входа в /admin
const ADMIN_TG_IDS = (process.env.ADMIN_TG_IDS || "").split(",").map(s => s.trim()).filter(Boolean);
// Почты админов через запятую: аккаунт, зарегистрированный (или вошедший кодом) на эту почту, — сразу админ
// Личные входы в админку: ADMIN_USERS=Tim:пароль,Max:пароль (создаёт MineSlay.bat). Если задано — общий ADMIN_PASSWORD не работает.
const ADMIN_USERS = (process.env.ADMIN_USERS || "").split(",").map(s => s.trim()).filter(Boolean)
  .map(s => { const [login, pass, title] = s.split(":"); return login && pass ? { name: login.trim(), pass, title: (title || login).trim() } : null; }).filter(u => u && u.name && u.pass.length >= 8);
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
const DEV_LOGIN = process.env.DEV_LOGIN === "1";           // вход без Telegram — ТОЛЬКО для теста на своём ПК
const PROD = process.env.NODE_ENV === "production";
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, ""); // адрес сайта для OAuth

// Вход через Google и Twitch (OAuth)
const OAUTH = {
  google: {
    id: process.env.GOOGLE_CLIENT_ID || "", secret: process.env.GOOGLE_CLIENT_SECRET || "",
    auth: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token",
    scope: "openid email profile", extra: { prompt: "select_account" }
  },
  twitch: {
    id: process.env.TWITCH_CLIENT_ID || "", secret: process.env.TWITCH_CLIENT_SECRET || "",
    auth: "https://id.twitch.tv/oauth2/authorize", token: "https://id.twitch.tv/oauth2/token",
    scope: "user:read:email", extra: { force_verify: "true" }
  },
  yandex: {
    id: process.env.YANDEX_CLIENT_ID || "", secret: process.env.YANDEX_CLIENT_SECRET || "",
    auth: "https://oauth.yandex.ru/authorize", token: "https://oauth.yandex.ru/token",
    scope: "", extra: { force_confirm: "yes" }
  },
  vk: { // VK ID (OAuth 2.1 с PKCE, секрет не нужен)
    id: process.env.VK_CLIENT_ID || "", secret: "-", pkce: true,
    auth: "https://id.vk.com/authorize", token: "https://id.vk.com/oauth2/auth",
    scope: "vkid.personal_info", extra: {}
  }
};
const oauthOn = (p) => !!(OAUTH[p] && OAUTH[p].id && OAUTH[p].secret);

// Вход по коду на почту (SMTP)
const SMTP = {
  host: process.env.SMTP_HOST || "", port: Number(process.env.SMTP_PORT || 465),
  user: process.env.SMTP_USER || "", pass: process.env.SMTP_PASS || "",
  from: process.env.SMTP_FROM || process.env.SMTP_USER || ""
};
const EMAIL_ON = !!(SMTP.host && SMTP.user && SMTP.pass) || DEV_LOGIN; // в DEV-режиме код печатается в консоль

// Капча: yandex (SmartCaptcha) или turnstile (Cloudflare)
const CAPTCHA = {
  provider: (process.env.CAPTCHA_PROVIDER || "").toLowerCase(),
  site: process.env.CAPTCHA_SITE_KEY || "", secret: process.env.CAPTCHA_SECRET || ""
};
const CAPTCHA_ON = ["yandex", "turnstile"].includes(CAPTCHA.provider) && !!CAPTCHA.site && !!CAPTCHA.secret;

const DATA = path.join(__dirname, "data");
const UPLOADS = path.join(DATA, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- База ----------
const db = new DatabaseSync(path.join(DATA, "mineslay.db"));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, tg_id INTEGER UNIQUE, name TEXT NOT NULL, username TEXT,
  dev INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  admin INTEGER DEFAULT 0, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS groups_(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, cols INTEGER DEFAULT 3, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS nominations(
  id INTEGER PRIMARY KEY, group_id INTEGER NOT NULL REFERENCES groups_(id) ON DELETE CASCADE,
  title TEXT NOT NULL, icon TEXT DEFAULT 'crown', descr TEXT DEFAULT '', sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS nominees(
  id INTEGER PRIMARY KEY, nomination_id INTEGER NOT NULL REFERENCES nominations(id) ON DELETE CASCADE,
  name TEXT NOT NULL, mc TEXT DEFAULT '', yt TEXT DEFAULT '', img TEXT DEFAULT '', img_type TEXT DEFAULT '',
  sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS votes(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nomination_id INTEGER NOT NULL REFERENCES nominations(id) ON DELETE CASCADE,
  nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  stage INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(user_id, nomination_id, stage));
CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY, provider TEXT NOT NULL, verifier TEXT DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS promo_clicks(id INTEGER PRIMARY KEY, place TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS giveaway_tasks_done(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, sponsor_id INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(user_id, sponsor_id));
CREATE TABLE IF NOT EXISTS giveaway_entries(
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS suggestions(
  id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  nomination_id INTEGER REFERENCES nominations(id) ON DELETE CASCADE,
  name TEXT NOT NULL, mc TEXT DEFAULT '', yt TEXT DEFAULT '', comment TEXT DEFAULT '',
  status TEXT DEFAULT 'new', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sponsors(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, descr TEXT DEFAULT '', url TEXT DEFAULT '',
  tg TEXT DEFAULT '', check_sub INTEGER DEFAULT 1, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS identities(
  provider TEXT NOT NULL, pid TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(provider, pid));
CREATE TABLE IF NOT EXISTS email_codes(
  email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER DEFAULT 0, sent_at INTEGER NOT NULL);
`);
// Новые колонки для баз, созданных прошлой версией
function addCol(table, col, def) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addCol("users", "via", "TEXT DEFAULT ''");
addCol("sessions", "captcha_until", "INTEGER DEFAULT 0");
addCol("sessions", "admin_name", "TEXT DEFAULT ''");
addCol("sessions", "owner", "INTEGER DEFAULT 0"); // вход владельца (логин из OWNER_LOGIN, по умолчанию 11111)
addCol("users", "consent_at", "INTEGER DEFAULT 0"); // когда дано согласие на обработку ПД
db.exec("CREATE TABLE IF NOT EXISTS admin_bans(ip TEXT PRIMARY KEY, fails INTEGER DEFAULT 0, banned INTEGER DEFAULT 0, last_at INTEGER DEFAULT 0, last_login TEXT DEFAULT '')");
addCol("users", "jury", "INTEGER DEFAULT 0");
addCol("groups_", "layout", "TEXT DEFAULT 'grid'");
addCol("nominees", "finalist", "INTEGER DEFAULT 0");
addCol("sponsors", "img", "TEXT DEFAULT ''");
addCol("sponsors", "banner", "TEXT DEFAULT ''");
addCol("users", "email", "TEXT DEFAULT ''");
addCol("users", "nick_lc", "TEXT DEFAULT ''");
addCol("users", "pass_hash", "TEXT DEFAULT ''");
addCol("users", "admin", "INTEGER DEFAULT 0");
addCol("users", "banned", "INTEGER DEFAULT 0");
addCol("suggestions", "ip", "TEXT DEFAULT ''");
addCol("giveaway_entries", "tg", "TEXT DEFAULT ''");
db.exec("CREATE TABLE IF NOT EXISTS suggest_bans(ip TEXT PRIMARY KEY, at INTEGER NOT NULL, note TEXT DEFAULT '')");
addCol("votes", "ip_hash", "TEXT DEFAULT ''");
db.exec(`CREATE TABLE IF NOT EXISTS reg_pending(
  email TEXT PRIMARY KEY, name TEXT NOT NULL, pass_hash TEXT NOT NULL, code_hash TEXT NOT NULL,
  expires INTEGER NOT NULL, attempts INTEGER DEFAULT 0, sent_at INTEGER NOT NULL)`);
db.exec("CREATE INDEX IF NOT EXISTS users_nick ON users(nick_lc)");
// старая таблица голосов без этапов -> переносим
if (!db.prepare("PRAGMA table_info(votes)").all().some(c => c.name === "stage")) {
  db.exec(`BEGIN;
    ALTER TABLE votes RENAME TO votes_old;
    CREATE TABLE votes(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nomination_id INTEGER NOT NULL REFERENCES nominations(id) ON DELETE CASCADE,
      nominee_id INTEGER NOT NULL REFERENCES nominees(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL, stage INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(user_id, nomination_id, stage));
    INSERT INTO votes SELECT user_id, nomination_id, nominee_id, created_at, 1 FROM votes_old;
    DROP TABLE votes_old; COMMIT;`);
}

const now = () => Date.now();
const q = (sql) => db.prepare(sql);
function tx(fn) {
  db.exec("BEGIN");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}
function getSetting(k, def) { const r = q("SELECT value FROM settings WHERE key=?").get(k); return r ? r.value : def; }
function setSetting(k, v) { q("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(k, String(v)); }

// Первый запуск — заливаем номинации и спонсоров
if (!q("SELECT COUNT(*) c FROM groups_").get().c) {
  const seed = require("./seed");
  tx(() => {
    seed.groups.forEach((g, gi) => {
      const gid = q("INSERT INTO groups_(title,cols,sort,layout) VALUES(?,?,?,?)").run(g.title, g.cols, gi, g.layout || "grid").lastInsertRowid;
      g.nominations.forEach((n, ni) => {
        const nid = q("INSERT INTO nominations(group_id,title,icon,sort) VALUES(?,?,?,?)").run(gid, n.title, n.icon, ni).lastInsertRowid;
        n.nominees.forEach((name, i) => {
          const p = seed.people[name] || {};
          q("INSERT INTO nominees(nomination_id,name,mc,yt,img,img_type,sort) VALUES(?,?,?,?,?,?,?)")
            .run(nid, name, p.mc || "", p.yt || "", p.img || "", p.img ? (p.type || "portrait") : "", i);
        });
      });
    });
    seed.sponsors.forEach((s, i) => q("INSERT INTO sponsors(name,descr,url,tg,check_sub,sort,img,banner) VALUES(?,?,?,?,?,?,?,?)").run(s.name, s.descr, s.url, s.tg, s.check, i, s.img || "", s.banner || ""));
    setSetting("voting_open", "1");
    setSetting("default_img", seed.defaultImg);
    Object.entries(seed.settings).forEach(([k, v]) => setSetting(k, typeof v === "string" ? v : JSON.stringify(v)));
    setSetting("default_img_type", "portrait");
  });
  console.log("База создана и заполнена стартовыми номинациями.");
}

// Новые иконки-награды для уже созданной базы: меняем только старые стандартные, свои иконки из админки не трогаем
[["Сильнейший SMPшер", "chestplate", "smp"], ["Мастер Копейщик", "spear", "spear"], ["Искрящийся Картер", "tntcart", "cart"],
 ["Бог Клинка", "sword", "blade"], ["Повелитель Булавы", "mace", "mace"], ["Лучший Трапер", "web", "trap"], ["Бесячий школьник", "slime", "kid"], ["Рейдж года", "fire", "rage"],
 ["Актёр года", "clapper", "actor"], ["Ролик года", "film", "video"], ["Ивент года", "rocket", "event"], ["Завоз года", "bucket", "bucket"]]
  .forEach(([t, old, nw]) => q("UPDATE nominations SET icon=? WHERE title=? AND icon=?").run(`/noms/${nw}.webp`, t, old));

// логотип Spotlight для уже созданной базы (если картинку ещё не ставили вручную)
q("UPDATE sponsors SET img='/sponsors/spotlight.png' WHERE name='Spotlight' AND img=''").run();

// вход через Telegram с сайта убран — режим «голосовать только через Telegram» больше не нужен
setSetting("require_tg", "0");

// дата церемонии: 17 декабря 2026, 17:17:17 МСК (один раз для уже созданной базы; дальше меняется в админке)
// разово: Kadro ведёт на страницу релизов GitHub, Чайхана — в Discord
// разово (people_v2): рендеры скинов и ники номинантов, логотипы серверов — по имени во всех номинациях.
// Картинки, загруженные вручную в админке (/uploads), не трогаем.
if (getSetting("people_v2", "") !== "1") {
  const seed = require("./seed");
  tx(() => {
    for (const [name, p] of Object.entries(seed.people)) {
      if (p.img) q("UPDATE nominees SET img=?, img_type=? WHERE name=? AND (img='' OR img LIKE '/people/%' OR img LIKE '/servers/%' OR img LIKE '/sponsors/%')").run(p.img, p.type || "portrait", name);
      if (p.mc) q("UPDATE nominees SET mc=? WHERE name=? AND mc=''").run(p.mc, name);
    }
  });
  setSetting("people_v2", "1");
}
// разово (people_v3): логотип сервера КОР
if (getSetting("people_v3", "") !== "1") {
  q("UPDATE nominees SET img='/servers/kor.webp', img_type='logo' WHERE name='КОР' AND img=''").run();
  setSetting("people_v3", "1");
}
// разово (people_v4): временная иконка «Фан СМП» (пока нет настоящей — заменить в админке)
if (getSetting("people_v4", "") !== "1") {
  q("UPDATE nominees SET img='/servers/fan.webp', img_type='logo' WHERE name='Фан СМП' AND img=''").run();
  setSetting("people_v4", "1");
}
// разово (giveaway_v1): включаем розыгрыш лицензии Minecraft (выключить/поменять приз — в админке, «Настройки»)
if (getSetting("giveaway_v1", "") !== "1") {
  let gw = {}; try { gw = JSON.parse(getSetting("giveaway", "{}")) || {}; } catch {}
  setSetting("giveaway", JSON.stringify({ on: true, title: gw.title || "Выиграй приз от MineSlay", text: gw.text || "Войди на сайт и участвуй в розыгрыше. Победителя выберем случайно в день церемонии.", prize: gw.prize || "Лицензия Minecraft" }));
  setSetting("giveaway_v1", "1");
}
// разово (icons_v2): вернуть кубки номинациям, у которых кубок случайно заменили пиксельной иконкой
if (getSetting("icons_v2", "") !== "1") {
  const seed = require("./seed");
  seed.groups.forEach(g => g.nominations.forEach(n => {
    if (/[\/.]/.test(n.icon || "")) q("UPDATE nominations SET icon=? WHERE title=? AND icon NOT LIKE '%/%'").run(n.icon, n.title);
  }));
  setSetting("icons_v2", "1");
}
// разово (email_canon_v1): почтовые аккаунты — к каноническому адресу (a.b+1@gmail.com -> ab@gmail.com).
// Если у одного ящика уже несколько аккаунтов — их не сливаем, а пишем в консоль: проверь их во вкладке «Проверка голосов».
if (getSetting("email_canon_v1", "") !== "1") {
  const seen = {};
  q("SELECT provider, pid, user_id FROM identities WHERE provider='email' ORDER BY user_id").all().forEach(r => {
    const c = canonEmail(r.pid);
    if (seen[c]) { console.warn(`! Почта ${c}: несколько аккаунтов (#${seen[c]} и #${r.user_id}) — возможная накрутка`); return; }
    seen[c] = r.user_id;
    if (c !== r.pid && !q("SELECT 1 FROM identities WHERE provider='email' AND pid=?").get(c)) q("UPDATE identities SET pid=? WHERE provider='email' AND pid=?").run(c, r.pid);
  });
  setSetting("email_canon_v1", "1");
}
// разово (tg_v1): Telegram-канал премии (значок в шапке рядом с «Войти» и в подвале; меняется в админке → «Сайт»)
if (getSetting("tg_v1", "") !== "1") {
  if (!getSetting("tg_url", "")) setSetting("tg_url", "https://t.me/+q_UnnwZfh4k4Mzhi");
  setSetting("tg_v1", "1");
}
// разово (icons_v3): у «Настоящего Тиктокера» — кубок с нотой вместо пиксельной плёнки
if (getSetting("icons_v3", "") !== "1") {
  q("UPDATE nominations SET icon='/noms/tiktok.webp' WHERE title LIKE '%иктокер%' AND icon NOT LIKE '%/%'").run();
  setSetting("icons_v3", "1");
}
// разово (icons_v4): новые иконки номинаций от команды (Норвол) — по названию номинации
if (getSetting("icons_v4", "") !== "1") {
  const map = [[/^сервер/i, "server"], [/тикток|тт\b/i, "tiktok"], [/ютубер/i, "soul"], [/аурафармер/i, "aura"], [/булав|мейс/i, "mace"],
    [/ивент/i, "event"], [/ролик/i, "video"], [/акт[её]р/i, "actor"], [/разраб/i, "dev"], [/школьник|шкил/i, "kid"], [/трап+ер/i, "trap"],
    [/аудитори/i, "audience"], [/клинк/i, "blade"], [/картер/i, "cart"], [/smp|смп/i, "smp"]];
  q("SELECT id, title FROM nominations").all().forEach(n => {
    const m = map.find(([re]) => re.test(n.title));
    if (m) q("UPDATE nominations SET icon=? WHERE id=?").run(`/noms/n-${m[1]}.webp`, n.id);
  });
  setSetting("icons_v4", "1");
}
// разово (icons_v5): корона, тиара и копьё для центральных номинаций и «Мастера Копейщика»
if (getSetting("icons_v5", "") !== "1") {
  q("SELECT id, title FROM nominations").all().forEach(n => {
    const k = /майнкрафтеш/i.test(n.title) ? "queen" : /майнкрафтер/i.test(n.title) ? "king" : /копейщик/i.test(n.title) ? "spear" : "";
    if (k) q("UPDATE nominations SET icon=? WHERE id=?").run(`/noms/n-${k}.webp`, n.id);
  });
  setSetting("icons_v5", "1");
}
// разово (kadro_logo_v1): новый логотип Kadro в карточке спонсора и в «Партнёрах премии» (зелёный баннер в бегущей строке не трогаем)
if (getSetting("kadro_logo_v1", "") !== "1") {
  q("UPDATE sponsors SET img='/sponsors/kadro-logo.webp' WHERE img='/sponsors/kadro.png'").run();
  setSetting("kadro_logo_v1", "1");
}
// разово (gw_tasks_v1): условия розыгрыша — скачать Kadro, подписаться на Divain7 и Зерчу
if (getSetting("gw_tasks_v1", "") !== "1") {
  let gw = {}; try { gw = JSON.parse(getSetting("giveaway", "{}")) || {}; } catch {} // jsonSetting объявлена ниже — тут нельзя
  const sp = q("SELECT id, name, url FROM sponsors ORDER BY sort, id").all();
  gw.tasks = [/kadro/i, /divain/i, /zerchu|зерчу/i].map(re => (sp.find(x => re.test(x.name + " " + x.url)) || {}).id).filter(Boolean);
  gw.text = "Выполни условия: скачай Kadro и подпишись на Divain7 и Зерчу — потом жми «Участвовать». Победителя выберем случайно в день церемонии и проверим подписки.";
  setSetting("giveaway", JSON.stringify(gw));
  setSetting("gw_tasks_v1", "1");
}
// разово (lockdown_v1): все открытые админки закрываются (войти заново по своему паролю), права админа,
// выданные обычным аккаунтам, снимаются. Логины 11111 и 22222 работают как раньше.
if (getSetting("lockdown_v1", "") !== "1") {
  q("DELETE FROM sessions WHERE admin=1").run();
  q("UPDATE users SET admin=0 WHERE admin=1").run();
  setSetting("user_admins_off", "1");
  setSetting("lockdown_v1", "1");
}
// Kadro: запоминаем его id (по нему замок и первое место); если спонсора нет — создаём заново
{
  let k = Number(getSetting("kadro_id", "0"));
  if (!k || !q("SELECT 1 FROM sponsors WHERE id=?").get(k)) {
    const f = q("SELECT id FROM sponsors WHERE name LIKE '%kadro%' OR url LIKE '%honeyjostar/kadro%' ORDER BY id").get();
    k = f ? f.id : Number(q("INSERT INTO sponsors(name,descr,url,tg,check_sub,sort,img,banner) VALUES(?,?,?,?,?,?,?,?)")
      .run("Kadro", "Бесплатный видеоредактор — на нём монтируют номинанты MineSlay.", "https://github.com/honeyjostar/kadro/releases/latest", "@kadroOffical", 1, 0, "/sponsors/kadro-logo.webp", "/sponsors/kadro-top.webp").lastInsertRowid);
    setSetting("kadro_id", String(k));
  }
}
// разово (gw_text_v2): в розыгрыше вместо скачивания Kadro — подписка на ТГК Kadro
if (getSetting("gw_text_v2", "") !== "1") {
  let gw = {}; try { gw = JSON.parse(getSetting("giveaway", "{}")) || {}; } catch {}
  if (/скачай Kadro/i.test(gw.text || "")) gw.text = "Выполни условия: подпишись на ТГК Kadro, Divain7 и Зерчу — потом жми «Участвовать». Победителя выберем случайно в день церемонии и проверим подписки.";
  setSetting("giveaway", JSON.stringify(gw));
  setSetting("gw_text_v2", "1");
}
// разово (logos_v1): загруженные в админке квадратные картинки номинантов показываем как круглые логотипы
if (getSetting("logos_v1", "") !== "1") {
  for (const n of q("SELECT id, img FROM nominees WHERE img<>'' AND img NOT LIKE '/%' AND img_type='portrait'").all()) {
    try { const sz = imageSize(fs.readFileSync(path.join(UPLOADS, n.img))); if (sz && Math.abs(sz.w - sz.h) <= sz.w * 0.06) q("UPDATE nominees SET img_type='logo' WHERE id=?").run(n.id); } catch {}
  }
  setSetting("logos_v1", "1");
}
// разово (wide_v1): широкие загрузки (превью роликов 16:9) — отдельный тип, чтобы не вылезали за карточку
if (getSetting("wide_v1", "") !== "1") {
  for (const n of q("SELECT id, img FROM nominees WHERE img<>'' AND img NOT LIKE '/%' AND img_type='portrait'").all()) {
    try { const sz = imageSize(fs.readFileSync(path.join(UPLOADS, n.img))); if (sz && sz.w > sz.h * 1.25) q("UPDATE nominees SET img_type='wide' WHERE id=?").run(n.id); } catch {}
  }
  setSetting("wide_v1", "1");
}
// разово (sponsors_v3): порядок спонсоров — Kadro, Divain7, Зерчу, Норвол, Чайхана, Spotlight
if (getSetting("sponsors_v3", "") !== "1") {
  const order = [/kadro/i, /divain/i, /zerchu|зерчу/i, /norvol|норвол/i, /chaihana|чайхан|6YffBNyEnk/i, /spotlight/i];
  const list = q("SELECT id,name,url FROM sponsors ORDER BY sort,id").all();
  tx(() => list.forEach((sp, i) => {
    const k = order.findIndex(re => re.test(sp.name + " " + sp.url));
    q("UPDATE sponsors SET sort=? WHERE id=?").run(k >= 0 ? k : order.length + i, sp.id);
  }));
  setSetting("sponsors_v3", "1");
}
// разово (piratus_v1): новый спонсор «Пиратус» (Minecraft-сервер по One Piece) — встаёт перед Чайханой
if (getSetting("piratus_v1", "") !== "1") {
  if (!q("SELECT 1 FROM sponsors WHERE url LIKE '%protasmc%' OR name='Пиратус'").get()) {
    const list = q("SELECT id,name,url FROM sponsors ORDER BY sort,id").all();
    const at = list.findIndex(sp => /chaihana|чайхан|6YffBNyEnk/i.test(sp.name + " " + sp.url));
    tx(() => {
      const id = Number(q("INSERT INTO sponsors(name,descr,url,tg,check_sub,sort,img) VALUES(?,?,?,?,0,0,?)")
        .run("Пиратус", "Minecraft-сервер по One Piece.", "https://t.me/protasmc", "@protasmc", "/sponsors/piratus.webp").lastInsertRowid);
      const ids = list.map(sp => sp.id);
      ids.splice(at >= 0 ? at : ids.length, 0, id);
      ids.forEach((sid, i) => q("UPDATE sponsors SET sort=? WHERE id=?").run(i, sid));
    });
  }
  setSetting("piratus_v1", "1");
}
// разово: ссылка Spotlight
if (getSetting("links_v2", "") !== "1") {
  q("UPDATE sponsors SET url=? WHERE name='Spotlight' AND (url='' OR url='https://t.me/')").run("https://t.me/spotlight_smp");
  setSetting("links_v2", "1");
}
if (getSetting("links_v1", "") !== "1") {
  q("UPDATE sponsors SET url=? WHERE name='Kadro' AND url LIKE '%/releases/download/%'").run("https://github.com/honeyjostar/kadro/releases/latest");
  q("UPDATE sponsors SET url=? WHERE name='Чайхана' AND (url='' OR url='https://t.me/')").run("https://discord.gg/6YffBNyEnk");
  setSetting("links_v1", "1");
}
if (getSetting("event_v2", "") !== "1") { setSetting("event_at", "2026-12-17T14:17:17.000Z"); setSetting("event_v2", "1"); }

// ---------- Защита голосов ----------
// IP не храним открытым текстом — только хэш с секретной солью: по нему видно «много аккаунтов с одного адреса», но сам адрес не узнать
let IP_SALT = getSetting("ip_salt", "");
if (!IP_SALT) { IP_SALT = crypto.randomBytes(24).toString("hex"); setSetting("ip_salt", IP_SALT); }
const ipHash = ip => crypto.createHash("sha256").update(IP_SALT + "|" + String(ip || "")).digest("hex").slice(0, 16);

// Резервные копии базы: раз в сутки в data/backups, хранятся последние 14
const BACKUPS = path.join(DATA, "backups");
function backupDb(tag) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const name = `mineslay-${new Date().toISOString().slice(0, 10)}${tag ? "-" + tag : ""}.db`, file = path.join(BACKUPS, name);
  if (fs.existsSync(file)) fs.rmSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const all = fs.readdirSync(BACKUPS).filter(f => f.endsWith(".db")).sort();
  all.slice(0, Math.max(0, all.length - 14)).forEach(f => fs.rmSync(path.join(BACKUPS, f), { force: true }));
  return name;
}
function dailyBackup() {
  try {
    const today = `mineslay-${new Date().toISOString().slice(0, 10)}.db`;
    if (!fs.existsSync(path.join(BACKUPS, today))) console.log("[бэкап] сохранён", backupDb(""));
  } catch (e) { console.error("[бэкап] не получилось:", e.message); }
}
dailyBackup(); setInterval(dailyBackup, 3600e3).unref();

// ---------- Приложение ----------
const app = express();
app.set("trust proxy", "loopback");
app.disable("x-powered-by");
app.use(express.json({ limit: "3mb" }));

// www.mineslay.pro -> mineslay.pro (иначе вход через Google/VK срывается: cookie на другом адресе)
app.use((req, res, next) => {
  const host = String(req.headers.host || "");
  if (/^www\./i.test(host) && /^https:\/\//.test(PUBLIC_URL) && req.method === "GET") return res.redirect(301, PUBLIC_URL + req.originalUrl);
  next();
});
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  if (PROD) res.setHeader("Strict-Transport-Security", "max-age=15552000"); // браузер всегда идёт по https
  // Все изменяющие запросы — только JSON (защита от подделки запросов с чужих сайтов)
  if (req.method !== "GET" && req.method !== "HEAD" && req.path.startsWith("/api/") && !req.is("application/json")) {
    return res.status(415).json({ error: "Нужен JSON" });
  }
  next();
});

// Простой лимит запросов по IP
const hits = new Map();
function limit(key, max, windowMs) {
  return (req, res, next) => {
    const k = key + ":" + req.ip, t = now();
    const h = hits.get(k) || { n: 0, t };
    if (t - h.t > windowMs) { h.n = 0; h.t = t; }
    h.n++; hits.set(k, h);
    if (h.n > max) return res.status(429).json({ error: "Слишком часто. Подожди немного." });
    next();
  };
}
setInterval(() => { const t = now(); for (const [k, h] of hits) if (t - h.t > 3600e3) hits.delete(k); }, 600e3).unref();

// ---------- Сессии ----------
function cookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach(p => { const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function startSession(res, userId, admin, adminName, owner) {
  const token = crypto.randomBytes(32).toString("hex");
  const days = userId ? 60 : 14; // вход только по паролю админки живёт 2 недели
  q("INSERT INTO sessions(token,user_id,admin,expires,admin_name,owner) VALUES(?,?,?,?,?,?)").run(token, userId, admin ? 1 : 0, now() + days * 864e5, adminName || "", owner ? 1 : 0);
  res.append("Set-Cookie", `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${PROD ? "; Secure" : ""}`);
}
app.use((req, res, next) => {
  const sid = cookies(req).sid;
  req.user = null; req.isAdmin = false; req.isOwner = false; req.sid = null; req.captchaOk = !CAPTCHA_ON;
  if (sid) {
    const s = q("SELECT * FROM sessions WHERE token=? AND expires>?").get(sid, now());
    if (s) {
      req.sid = sid;
      req.isAdmin = !!s.admin; req.adminName = s.admin_name || ""; req.isOwner = !!(s.admin && s.owner);
      req.captchaOk = !CAPTCHA_ON || (s.captcha_until || 0) > now();
      if (s.user_id) {
        req.user = q("SELECT * FROM users WHERE id=?").get(s.user_id) || null;
        if (getSetting("user_admins_off", "0") !== "1") { // владелец может выключить админку через обычные аккаунты
          if (req.user && req.user.tg_id && ADMIN_TG_IDS.includes(String(req.user.tg_id))) req.isAdmin = true;
          if (req.user && (req.user.admin || (req.user.email && ADMIN_EMAILS.includes(req.user.email)))) req.isAdmin = true;
        }
        if (req.isAdmin && !req.adminName && req.user) req.adminName = req.user.name || "";
      }
    }
  }
  next();
});
setInterval(() => q("DELETE FROM sessions WHERE expires<?").run(now()), 3600e3).unref();

const needUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: "Сначала войди" });
const needAdmin = (req, res, next) => req.isAdmin ? next() : res.status(403).json({ error: "Только для админа" });
const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
const int = (v) => { const n = Number(v); return Number.isInteger(n) ? n : 0; };
function safeUrl(u) {
  u = str(u, 300);
  if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const x = new URL(u); return (x.protocol === "https:" || x.protocol === "http:") ? x.href : ""; } catch { return ""; }
}

// ---------- Telegram ----------
function checkTelegramAuth(data) {
  if (!BOT_TOKEN || !data || !data.hash) return false;
  const { hash, ...rest } = data;
  const check = Object.keys(rest).sort().map(k => `${k}=${rest[k]}`).join("\n");
  const secret = crypto.createHash("sha256").update(BOT_TOKEN).digest();
  const h = crypto.createHmac("sha256", secret).update(check).digest("hex");
  if (h.length !== String(hash).length || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(String(hash)))) return false;
  return now() / 1000 - Number(rest.auth_date) < 86400;
}
async function tg(method, params) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/${method}?` + new URLSearchParams(params);
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  return r.json();
}

// Кэш подписок: запоминаем только «подписан», чтобы после подписки проверка сразу проходила
const subCache = new Map(); // `${tgId}:${chat}` -> время
const subUrl = (s) => s.tg ? "https://t.me/" + s.tg.replace(/^@/, "") : s.url;
async function subscriptions(user) {
  const list = q("SELECT * FROM sponsors WHERE check_sub=1 AND tg<>'' ORDER BY sort,id").all();
  // Без бота (тестовый режим) или у dev-пользователя проверку пропускаем
  if (!BOT_TOKEN || !user.tg_id) return list.map(s => ({ id: s.id, name: s.name, url: subUrl(s), ok: true, skipped: true }));
  return Promise.all(list.map(async s => {
    const key = user.tg_id + ":" + s.tg;
    const c = subCache.get(key);
    if (c && now() - c < 10 * 60e3) return { id: s.id, name: s.name, url: subUrl(s), ok: true };
    try {
      const r = await tg("getChatMember", { chat_id: s.tg, user_id: user.tg_id });
      if (!r.ok) { // бот не админ в канале или канал указан неверно — не блокируем людей
        console.warn(`[подписка] не могу проверить ${s.tg}: ${r.description}`);
        return { id: s.id, name: s.name, url: subUrl(s), ok: true, skipped: true };
      }
      const st = r.result.status;
      const ok = ["creator", "administrator", "member"].includes(st) || (st === "restricted" && r.result.is_member);
      if (ok) subCache.set(key, now());
      return { id: s.id, name: s.name, url: subUrl(s), ok };
    } catch (e) {
      console.warn(`[подписка] ошибка сети для ${s.tg}: ${e.message}`);
      return { id: s.id, name: s.name, url: subUrl(s), ok: true, skipped: true };
    }
  }));
}

// ---------- Итоги ----------
const stageNow = () => Number(getSetting("stage", "1")) === 2 ? 2 : 1;
const jsonSetting = (k, def) => { try { return JSON.parse(getSetting(k, "")) ; } catch { return def; } };
// Счёт номинанта: (100 - вес жюри)% — доля голосов зрителей, вес жюри% — доля голосов жюри
function tally(stage) {
  const jw = Math.min(100, Math.max(0, Number(getSetting("jury_weight", "30")))) / 100;
  const rows = q(`SELECT v.nomination_id nom, v.nominee_id nee, u.jury jury, COUNT(*) c FROM votes v JOIN users u ON u.id=v.user_id
    WHERE v.stage=? AND u.banned=0 GROUP BY 1,2,3`).all(stage);
  const per = {}; // nom -> {aud:{nee:c}, jury:{nee:c}, audT, juryT}
  rows.forEach(r => {
    const t = per[r.nom] || (per[r.nom] = { aud: {}, jury: {}, audT: 0, juryT: 0 });
    if (r.jury) { t.jury[r.nee] = (t.jury[r.nee] || 0) + r.c; t.juryT += r.c; }
    else { t.aud[r.nee] = (t.aud[r.nee] || 0) + r.c; t.audT += r.c; }
  });
  const res = {}; // nee -> {aud, jury, score}
  Object.values(per).forEach(t => {
    const ids = new Set([...Object.keys(t.aud), ...Object.keys(t.jury)]);
    ids.forEach(id => {
      const a = t.audT ? (t.aud[id] || 0) / t.audT : 0, j = t.juryT ? (t.jury[id] || 0) / t.juryT : 0;
      const score = t.juryT && t.audT ? a * (1 - jw) + j * jw : (t.juryT ? j : a);
      res[id] = { aud: t.aud[id] || 0, jury: t.jury[id] || 0, score };
    });
  });
  return res;
}
function winners() {
  const st = stageNow(), t = tally(st), out = [];
  q("SELECT n.*, g.sort gs FROM nominations n JOIN groups_ g ON g.id=n.group_id ORDER BY g.sort, n.sort").all().forEach(n => {
    let list = q("SELECT * FROM nominees WHERE nomination_id=?").all(n.id);
    if (st === 2) list = list.filter(x => x.finalist);
    let best = null;
    list.forEach(x => { const sc = (t[x.id] || {}).score || 0; if (sc > 0 && (!best || sc > best.sc)) best = { x, sc }; });
    if (best) out.push({ nomination: n.title, icon: n.icon, name: best.x.name, yt: best.x.yt, ...imgOut(best.x) });
  });
  return out;
}

// ---------- Публичное API ----------
// Картинки: файлы из админки лежат в data/uploads, встроенные рендеры — в public/people (путь с «/»)
const imgUrl = (f) => !f ? "" : (f.startsWith("/") ? f : "/uploads/" + f);
function imgOut(n) { return n.img ? { img: imgUrl(n.img), imgType: n.img_type } : {}; }
function publicState(req) {
  const groups = q("SELECT * FROM groups_ ORDER BY sort,id").all();
  const noms = q("SELECT * FROM nominations ORDER BY sort,id").all();
  const nees = q("SELECT * FROM nominees ORDER BY sort,id").all();
  const sponsors = kadroFirst(q("SELECT id,name,descr,url,tg,check_sub,img,banner FROM sponsors ORDER BY sort,id").all());
  const myVotes = {};
  const stage = stageNow();
  if (req.user) q("SELECT nomination_id,nominee_id FROM votes WHERE user_id=? AND stage=?").all(req.user.id, stage).forEach(v => myVotes[v.nomination_id] = v.nominee_id);
  const gw = jsonSetting("giveaway", {});
  const defImg = getSetting("default_img", "");
  return {
    groups: groups.map(g => ({
      id: g.id, title: g.title, cols: g.cols, layout: g.layout || "grid",
      nominations: noms.filter(n => n.group_id === g.id).map(n => ({
        id: n.id, title: n.title, icon: n.icon, descr: n.descr,
        nominees: nees.filter(x => x.nomination_id === n.id && (stage === 1 || x.finalist)).map(x => ({ id: x.id, name: x.name, mc: x.mc, yt: x.yt, ...imgOut(x) }))
      }))
    })),
    sponsors: sponsors.map(s => ({ id: s.id, name: s.name, descr: s.descr, url: s.url, sub: subUrl(s), required: !!(s.check_sub), img: imgUrl(s.img), banner: s.banner ? imgUrl(s.banner) : "" })),
    me: req.user ? { name: req.user.name, username: req.user.username, via: req.user.via || (req.user.tg_id ? "telegram" : ""), tg: !!req.user.tg_id, admin: req.isAdmin, email: req.user.email || "", pass: !!req.user.pass_hash } : (req.isAdmin ? { name: req.adminName || "Админ", admin: true, noUser: true } : null),
    myVotes,
    votingOpen: getSetting("voting_open", "1") === "1",
    login: {
      telegram: !!(BOT_TOKEN && BOT_USERNAME), bot: BOT_USERNAME, dev: DEV_LOGIN,
      google: oauthOn("google"), twitch: oauthOn("twitch"), yandex: oauthOn("yandex"), vk: oauthOn("vk"), email: EMAIL_ON
    },
    stage,
    event: { at: getSetting("event_at", ""), title: getSetting("event_title", "Церемония MineSlay"), stream: getSetting("stream_url", "") },
    links: { support: getSetting("support_url", ""), tg: getSetting("tg_url", ""), vk: getSetting("vk_url", ""), yt: getSetting("yt_url", "") },
    about: jsonSetting("about_slides", []),
    results: getSetting("results_public", "0") === "1" ? winners() : null,
    giveaway: gw.on ? {
      title: gw.title || "Розыгрыш", text: gw.text || "", prize: gw.prize || "",
      joined: !!(req.user && q("SELECT 1 FROM giveaway_entries WHERE user_id=?").get(req.user.id)),
      // условие = подписка: если у спонсора есть Telegram-канал — ведём в него (у Kadro — ТГК, а не скачивание)
      tasks: gwTasks(gw).map(sp => ({ id: sp.id, name: sp.id === kadroId() ? "ТГК Kadro" : sp.name, url: tgLink(sp), img: imgUrl(sp.img),
        done: !!(req.user && q("SELECT 1 FROM giveaway_tasks_done WHERE user_id=? AND sponsor_id=?").get(req.user.id, sp.id)) })),
      winner: getSetting("giveaway_winner", "")
    } : null,
    captcha: CAPTCHA_ON ? { provider: CAPTCHA.provider, site: CAPTCHA.site } : null,
    requireTg: getSetting("require_tg", "0") === "1",
    defaultFig: defImg ? { img: imgUrl(defImg), imgType: getSetting("default_img_type", "portrait") } : { img: "/skin.png", imgType: "skin" }
  };
}
app.get("/api/state", (req, res) => res.json(publicState(req)));

app.post("/api/auth/telegram", limit("login", 20, 600e3), (req, res) => {
  const d = req.body || {};
  const data = {};
  ["id", "first_name", "last_name", "username", "photo_url", "auth_date", "hash"].forEach(k => { if (d[k] != null) data[k] = String(d[k]); });
  if (!checkTelegramAuth(data)) return res.status(403).json({ error: "Telegram не подтвердил вход" });
  const name = str([data.first_name, data.last_name].filter(Boolean).join(" ") || data.username || "Игрок", 64);
  q(`INSERT INTO users(tg_id,name,username,via,created_at) VALUES(?,?,?,'telegram',?)
     ON CONFLICT(tg_id) DO UPDATE SET name=excluded.name, username=excluded.username`).run(Number(data.id), name, data.username || "", now());
  const u = q("SELECT id FROM users WHERE tg_id=?").get(Number(data.id));
  startSession(res, u.id, false);
  res.json({ ok: true });
});

app.post("/api/auth/dev", limit("login", 30, 600e3), (req, res) => {
  if (!DEV_LOGIN) return res.status(404).json({ error: "Выключено" });
  // тестовый вход: по нику или «как будто через VK/Google/…», пока ключи этих сервисов не подключены
  const VIA = { vk: "VK", google: "Google", yandex: "Яндекс", twitch: "Twitch", telegram: "Telegram" };
  const via = VIA[req.body.via] ? req.body.via : "dev";
  const name = str(req.body.name, 32) || (via !== "dev" ? "Тест " + VIA[via] : "");
  if (!name) return res.status(400).json({ error: "Введи ник" });
  let u = q("SELECT id FROM users WHERE dev=1 AND name=? AND via=?").get(name, via);
  if (!u) u = { id: q("INSERT INTO users(name,dev,via,created_at) VALUES(?,1,?,?)").run(name, via, now()).lastInsertRowid };
  startSession(res, u.id, false);
  res.json({ ok: true });
});

app.post("/api/auth/logout", (req, res) => {
  if (req.sid) q("DELETE FROM sessions WHERE token=?").run(req.sid);
  res.append("Set-Cookie", "sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/subs", needUser, async (req, res) => {
  const list = await subscriptions(req.user);
  res.json({ ok: list.every(s => s.ok), channels: list });
});

// ---------- Вход: Google / Twitch / почта ----------
// Находит или создаёт пользователя по внешнему аккаунту
function loginIdentity(provider, pid, name, username) {
  pid = String(pid);
  const idn = q("SELECT user_id FROM identities WHERE provider=? AND pid=?").get(provider, pid);
  if (idn) {
    // у почтового аккаунта имя — это ник из регистрации, его не трогаем
    if (provider !== "email") q("UPDATE users SET name=?, username=? WHERE id=?").run(str(name, 64) || "Игрок", str(username, 64), idn.user_id);
    return idn.user_id;
  }
  return tx(() => {
    const uid = Number(q("INSERT INTO users(name,username,via,created_at,consent_at) VALUES(?,?,?,?,?)").run(str(name, 64) || "Игрок", str(username, 64), provider, now(), now()).lastInsertRowid);
    q("INSERT INTO identities(provider,pid,user_id) VALUES(?,?,?)").run(provider, pid, uid);
    return uid;
  });
}

app.get("/auth/:provider", limit("oauth", 30, 600e3), (req, res) => {
  const p = req.params.provider;
  if (!oauthOn(p)) return res.redirect("/?login=off");
  if (req.query.pd !== "1") return res.redirect("/?login=consent"); // без согласия на обработку ПД не пускаем
  const cfg = OAUTH[p], state = crypto.randomBytes(16).toString("hex");
  const verifier = cfg.pkce ? crypto.randomBytes(32).toString("base64url") : "";
  res.append("Set-Cookie", `os_state=${state}.${p}.${verifier}; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=600${PROD ? "; Secure" : ""}`);
  // метку храним и на сервере: если человек начал вход во встроенном браузере Telegram/VK, а вернулся в Chrome, cookie там нет
  q("INSERT OR REPLACE INTO oauth_states(state,provider,verifier,created) VALUES(?,?,?,?)").run(state, p, verifier, now());
  q("DELETE FROM oauth_states WHERE created<?").run(now() - 15 * 60e3);
  const params = new URLSearchParams({
    client_id: cfg.id, redirect_uri: `${PUBLIC_URL}/auth/${p}/callback`, response_type: "code", state, ...cfg.extra
  });
  if (cfg.scope) params.set("scope", cfg.scope);
  if (cfg.pkce) { params.set("code_challenge", crypto.createHash("sha256").update(verifier).digest("base64url")); params.set("code_challenge_method", "S256"); }
  res.redirect(cfg.auth + "?" + params);
});

app.get("/auth/:provider/callback", limit("oauth", 30, 600e3), async (req, res) => {
  const p = req.params.provider, fail = (why) => { console.warn(`[${p}] вход не удался: ${why}`); res.redirect("/?login=error"); };
  if (!oauthOn(p)) return res.redirect("/?login=off");
  let [state, sp, verifier] = String(cookies(req).os_state || "").split(".");
  res.append("Set-Cookie", "os_state=; Path=/auth; HttpOnly; SameSite=Lax; Max-Age=0");
  const qs = String(req.query.state || "");
  const row = /^[0-9a-f]{32}$/.test(qs) ? q("SELECT * FROM oauth_states WHERE state=? AND provider=? AND created>?").get(qs, p, now() - 15 * 60e3) : null;
  if (row) { q("DELETE FROM oauth_states WHERE state=?").run(qs); state = qs; sp = p; verifier = row.verifier; } // одноразовая
  if (!state || sp !== p || state !== qs) return fail(qs ? "state не совпал (метка устарела или уже использована)" : "нет state");
  if (!req.query.code) return fail(req.query.error || "нет кода");
  const cfg = OAUTH[p];
  try {
    const tr = await fetch(cfg.token, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(cfg.pkce
        ? { client_id: cfg.id, code: String(req.query.code), grant_type: "authorization_code", redirect_uri: `${PUBLIC_URL}/auth/${p}/callback`,
            code_verifier: verifier || "", device_id: String(req.query.device_id || ""), state }
        : { client_id: cfg.id, client_secret: cfg.secret, code: String(req.query.code), grant_type: "authorization_code", redirect_uri: `${PUBLIC_URL}/auth/${p}/callback` })
    }).then(r => r.json());
    if (!tr.access_token) return fail(JSON.stringify(tr).slice(0, 200));
    let uid;
    if (p === "google") {
      const u = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: "Bearer " + tr.access_token }, signal: AbortSignal.timeout(8000) }).then(r => r.json());
      if (!u.sub) return fail("нет профиля");
      uid = loginIdentity("google", u.sub, u.name || (u.email || "").split("@")[0], "");
    } else if (p === "yandex") {
      const u = await fetch("https://login.yandex.ru/info?format=json", { headers: { Authorization: "OAuth " + tr.access_token }, signal: AbortSignal.timeout(8000) }).then(r => r.json());
      if (!u.id) return fail("нет профиля");
      uid = loginIdentity("yandex", u.id, u.display_name || u.real_name || u.login, u.login);
    } else if (p === "vk") {
      const u = await fetch("https://id.vk.com/oauth2/user_info", {
        method: "POST", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: cfg.id, access_token: tr.access_token })
      }).then(r => r.json());
      const v = u.user;
      if (!v || !v.user_id) return fail("нет профиля");
      uid = loginIdentity("vk", v.user_id, [v.first_name, v.last_name].filter(Boolean).join(" "), "");
    } else {
      const u = await fetch("https://api.twitch.tv/helix/users", { headers: { Authorization: "Bearer " + tr.access_token, "Client-Id": cfg.id }, signal: AbortSignal.timeout(8000) }).then(r => r.json());
      const t = u.data && u.data[0];
      if (!t) return fail("нет профиля");
      uid = loginIdentity("twitch", t.id, t.display_name || t.login, t.login);
    }
    startSession(res, uid, false);
    res.redirect("/?login=ok");
  } catch (e) { fail(e.message); }
});

// Почта: код из 6 цифр
let mailer = null;
function sendMail(to, subject, html) {
  if (!SMTP.host) { console.log(`[DEV] письмо для ${to}: ${subject}\n${html.replace(/<[^>]+>/g, " ")}`); return Promise.resolve(); }
  if (!mailer) mailer = require("nodemailer").createTransport({ host: SMTP.host, port: SMTP.port, secure: SMTP.port === 465, auth: { user: SMTP.user, pass: SMTP.pass } });
  return mailer.sendMail({ from: `MineSlay <${SMTP.from}>`, to, subject, html });
}
const codeHash = (email, code) => crypto.createHash("sha256").update(email + ":" + code + ":" + (BOT_TOKEN || ADMIN_PASSWORD || "mineslay")).digest("hex");
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,}$/i;
// Одна почта = один аккаунт. Gmail не различает точки и «+приписку» (a.b+1@gmail.com = ab@gmail.com),
// Яндекс — домены ya.ru/yandex.* и точку/дефис. Без этого один ящик даёт сколько угодно аккаунтов для накрутки.
// (список доменов — внутри функции: разовые правки при запуске вызывают её раньше, чем доходит до этой строки)
function canonEmail(e) {
  const YANDEX_DOMAINS = ["yandex.ru", "ya.ru", "yandex.com", "yandex.by", "yandex.kz", "yandex.ua", "yandex.uz", "narod.ru"];
  e = String(e || "").trim().toLowerCase();
  const at = e.lastIndexOf("@"); if (at < 1) return e;
  let local = e.slice(0, at).split("+")[0], dom = e.slice(at + 1);
  if (dom === "gmail.com" || dom === "googlemail.com") { local = local.replace(/\./g, ""); dom = "gmail.com"; }
  if (YANDEX_DOMAINS.includes(dom)) { local = local.replace(/\./g, "-"); dom = "yandex.ru"; }
  return local + "@" + dom;
}
// одноразовые почты (временные ящики на 10 минут) — для голосования не годятся
const DISPOSABLE = new Set(("mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org guerrillamailblock.com sharklasers.com grr.la pokemail.net spam4.me " +
  "10minutemail.com 10minutemail.net 10minemail.com temp-mail.org temp-mail.io tempmail.com tempmail.net tempmail.plus tempmailo.com tempm.com tempr.email " +
  "yopmail.com yopmail.net yopmail.fr cool.fr.nf jetable.fr.nf trashmail.com trashmail.de trashmail.net dispostable.com maildrop.cc getnada.com nada.email " +
  "mohmal.com emailondeck.com fakeinbox.com mintemail.com mytemp.email throwawaymail.com tempinbox.com mailnesia.com mail.tm mail.gw dropmail.me " +
  "1secmail.com 1secmail.org 1secmail.net emlpro.com emltmp.com emlhub.com spamgourmet.com burnermail.io inboxkitten.com tmpmail.org tmpmail.net " +
  "minuteinbox.com crazymailing.com discard.email mailpoof.com emailfake.com generator.email fexpost.com fextemp.com byom.de mailcatch.com " +
  "tempail.com tempmailaddress.com moakt.com tmail.ws tmails.net harakirimail.com mailforspam.com spambox.us anonbox.net 33mail.com " +
  "tempmail.dev tempmail.lol internxt.com emailtemporanea.net correotemporal.org").split(" "));
const isDisposable = (e) => { const d = String(e).slice(String(e).lastIndexOf("@") + 1).toLowerCase(); return DISPOSABLE.has(d) || [...DISPOSABLE].some(x => d.endsWith("." + x)); };

app.post("/api/auth/email/start", limit("email", 8, 900e3), async (req, res) => {
  if (!EMAIL_ON) return res.status(404).json({ error: "Вход по почте выключен" });
  const email = str(req.body.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Проверь адрес почты" });
  if (isDisposable(email)) return res.status(400).json({ error: "Одноразовая почта не подходит — используй свой обычный ящик" });
  if (CAPTCHA_ON && !(await verifyCaptcha(req.body.captcha, req.ip))) return res.status(400).json({ error: "Пройди капчу ещё раз", captchaFail: true });
  const key = canonEmail(email);
  const prev = q("SELECT sent_at FROM email_codes WHERE email=?").get(key);
  if (prev && now() - prev.sent_at < 60e3) return res.json({ ok: true, already: true }); // код только что ушёл (в т.ч. повтор запроса при обрыве связи)
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
  q(`INSERT INTO email_codes(email,code_hash,expires,attempts,sent_at) VALUES(?,?,?,0,?)
     ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash, expires=excluded.expires, attempts=0, sent_at=excluded.sent_at`)
    .run(key, codeHash(key, code), now() + 10 * 60e3, now());
  try {
    await sendMail(email, `Код входа MineSlay: ${code}`,
      `<div style="font-family:Arial,sans-serif;font-size:16px"><p>Твой код для входа на MineSlay:</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p><p>Код действует 10 минут. Если это был не ты — просто проигнорируй письмо.</p></div>`);
    // без SMTP в тестовом режиме письмо не уходит — отдаём код сразу на экран
    res.json(!SMTP.host && DEV_LOGIN ? { ok: true, devCode: code } : { ok: true });
  } catch (e) {
    console.error("[почта] не отправилось:", e.message);
    q("DELETE FROM email_codes WHERE email=?").run(key);
    res.status(502).json({ error: "Не получилось отправить письмо. Попробуй позже." });
  }
});

app.post("/api/auth/email/verify", limit("email-verify", 30, 900e3), (req, res) => {
  const email = str(req.body.email, 254).toLowerCase(), code = str(req.body.code, 6).replace(/\D/g, ""), key = canonEmail(email);
  const row = q("SELECT * FROM email_codes WHERE email=?").get(key);
  if (!row || row.expires < now()) return res.status(400).json({ error: "Код устарел. Запроси новый." });
  if (row.attempts >= 5) return res.status(429).json({ error: "Слишком много попыток. Запроси новый код." });
  const ok = code.length === 6 && crypto.timingSafeEqual(Buffer.from(codeHash(key, code)), Buffer.from(row.code_hash));
  if (!ok) { q("UPDATE email_codes SET attempts=attempts+1 WHERE email=?").run(key); return res.status(400).json({ error: "Неверный код" }); }
  q("DELETE FROM email_codes WHERE email=?").run(key);
  const uid = loginIdentity("email", key, email.split("@")[0], "");
  q("UPDATE users SET email=? WHERE id=? AND email=''").run(email, uid);
  startSession(res, uid, false);
  // капчу человек уже прошёл при запросе кода
  if (CAPTCHA_ON) q("UPDATE sessions SET captcha_until=? WHERE user_id=? AND captcha_until=0").run(now() + 12 * 3600e3, uid);
  res.json({ ok: true });
});
setInterval(() => q("DELETE FROM email_codes WHERE expires<?").run(now()), 3600e3).unref();

// ---------- Регистрация по нику, почте и паролю ----------
// 1) ник + почта + пароль -> на почту уходит код; 2) код верный -> аккаунт создан и вход выполнен.
// Пароль хранится только как хэш scrypt с солью.
const NICK_RE = /^[A-Za-zА-Яа-яЁё0-9_]{3,24}$/;
function hashPass(p) {
  const salt = crypto.randomBytes(16);
  return "scrypt$" + salt.toString("hex") + "$" + crypto.scryptSync(p, salt, 64).toString("hex");
}
function checkPass(p, stored) {
  const [kind, salt, hash] = String(stored || "").split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const a = crypto.scryptSync(p, Buffer.from(salt, "hex"), 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const nickTaken = (lc, exceptEmail) => !!q("SELECT 1 FROM users WHERE nick_lc=? AND email<>?").get(lc, exceptEmail || "");

app.post("/api/auth/register/start", limit("reg", 6, 900e3), async (req, res) => {
  if (!EMAIL_ON) return res.status(404).json({ error: "Регистрация по почте выключена: не настроена отправка писем (SMTP)" });
  const name = str(req.body.name, 24), email = str(req.body.email, 254).toLowerCase(), pass = String(req.body.password || "");
  if (!NICK_RE.test(name)) return res.status(400).json({ error: "Ник: 3–24 символа, буквы, цифры и _" });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Проверь адрес почты" });
  if (isDisposable(email)) return res.status(400).json({ error: "Одноразовая почта не подходит — используй свой обычный ящик" });
  const key = canonEmail(email);
  if (pass.length < 8 || pass.length > 128) return res.status(400).json({ error: "Пароль — от 8 символов" });
  if (req.body.consent !== true) return res.status(400).json({ error: "Нужно согласие на обработку персональных данных" });
  if (CAPTCHA_ON && !(await verifyCaptcha(req.body.captcha, req.ip))) return res.status(400).json({ error: "Пройди капчу ещё раз", captchaFail: true });
  if (q("SELECT 1 FROM users WHERE email=? AND pass_hash<>''").get(email) ||
      q("SELECT 1 FROM identities i JOIN users u ON u.id=i.user_id WHERE i.provider='email' AND i.pid=? AND u.pass_hash<>''").get(key)) return res.status(409).json({ error: "Эта почта уже зарегистрирована. Войди или восстанови доступ кодом." });
  if (isAdminLogin(name) || nickTaken(name.toLowerCase(), email)) return res.status(409).json({ error: "Такой ник уже занят" });
  const prev = q("SELECT sent_at FROM reg_pending WHERE email=?").get(key);
  if (prev && now() - prev.sent_at < 60e3) { // код только что ушёл — обновляем ник и пароль, письмо второй раз не шлём
    q("UPDATE reg_pending SET name=?, pass_hash=? WHERE email=?").run(name, hashPass(pass), key);
    return res.json({ ok: true, already: true });
  }
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, "0");
  q(`INSERT INTO reg_pending(email,name,pass_hash,code_hash,expires,attempts,sent_at) VALUES(?,?,?,?,?,0,?)
     ON CONFLICT(email) DO UPDATE SET name=excluded.name, pass_hash=excluded.pass_hash, code_hash=excluded.code_hash,
     expires=excluded.expires, attempts=0, sent_at=excluded.sent_at`)
    .run(key, name, hashPass(pass), codeHash(key, code), now() + 15 * 60e3, now());
  try {
    await sendMail(email, `Код подтверждения MineSlay: ${code}`,
      `<div style="font-family:Arial,sans-serif;font-size:16px"><p>Привет, ${name.replace(/[<>&]/g, "")}! Подтверди регистрацию на MineSlay:</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p><p>Код действует 15 минут. Если ты не регистрировался — просто проигнорируй письмо.</p></div>`);
    res.json(!SMTP.host && DEV_LOGIN ? { ok: true, devCode: code } : { ok: true });
  } catch (e) {
    console.error("[почта] не отправилось:", e.message);
    q("DELETE FROM reg_pending WHERE email=?").run(key);
    res.status(502).json({ error: "Не получилось отправить письмо. Попробуй позже." });
  }
});

app.post("/api/auth/register/verify", limit("reg-verify", 30, 900e3), (req, res) => {
  const email = str(req.body.email, 254).toLowerCase(), code = str(req.body.code, 6).replace(/\D/g, ""), key = canonEmail(email);
  const r = q("SELECT * FROM reg_pending WHERE email=?").get(key);
  if (!r || r.expires < now()) return res.status(400).json({ error: "Код устарел. Зарегистрируйся ещё раз." });
  if (r.attempts >= 5) return res.status(429).json({ error: "Слишком много попыток. Запроси новый код." });
  const ok = code.length === 6 && crypto.timingSafeEqual(Buffer.from(codeHash(key, code)), Buffer.from(r.code_hash));
  if (!ok) { q("UPDATE reg_pending SET attempts=attempts+1 WHERE email=?").run(key); return res.status(400).json({ error: "Неверный код" }); }
  if (nickTaken(r.name.toLowerCase(), email)) return res.status(409).json({ error: "Пока ты подтверждал, ник заняли. Выбери другой." });
  q("DELETE FROM reg_pending WHERE email=?").run(key);
  // если человек уже входил по коду на эту почту — дописываем пароль в тот же аккаунт
  const uid = loginIdentity("email", key, r.name, "");
  q("UPDATE users SET name=?, email=?, nick_lc=?, pass_hash=?, consent_at=CASE WHEN consent_at=0 THEN ? ELSE consent_at END WHERE id=?").run(r.name, email, r.name.toLowerCase(), r.pass_hash, now(), uid);
  startSession(res, uid, false);
  if (CAPTCHA_ON) q("UPDATE sessions SET captcha_until=? WHERE user_id=? AND captcha_until=0").run(now() + 12 * 3600e3, uid);
  res.json({ ok: true });
});

// вход по почте или нику + паролю
app.post("/api/auth/password", limit("pass", 10, 600e3), (req, res) => {
  const login = str(req.body.login, 254).toLowerCase(), pass = String(req.body.password || "").slice(0, 128);
  if (!login || !pass) return res.status(400).json({ error: "Введи почту или ник и пароль" });
  if (isAdminLogin(login)) return adminLoginDo(req, res, login, pass); // скрытый вход админа через обычную форму
  const u = q("SELECT id, pass_hash FROM users WHERE pass_hash<>'' AND (email=? OR nick_lc=? OR id IN (SELECT user_id FROM identities WHERE provider='email' AND pid=?))").get(login, login, canonEmail(login));
  // хэшируем даже для несуществующего аккаунта, чтобы по времени ответа нельзя было угадать почту
  const good = checkPass(pass, u ? u.pass_hash : "scrypt$00$00") && !!u;
  if (!good) return res.status(400).json({ error: "Неверная почта/ник или пароль" });
  startSession(res, u.id, false);
  res.json({ ok: true });
});

// новый пароль: только для вошедшего (например, вошёл по коду с почты, потому что забыл пароль)
app.post("/api/auth/set-password", limit("pass", 10, 600e3), (req, res) => {
  if (!req.user) return res.status(401).json({ error: "Сначала войди" });
  const pass = String(req.body.password || "");
  if (pass.length < 8 || pass.length > 128) return res.status(400).json({ error: "Пароль — от 8 символов" });
  q("UPDATE users SET pass_hash=? WHERE id=?").run(hashPass(pass), req.user.id);
  res.json({ ok: true });
});
setInterval(() => q("DELETE FROM reg_pending WHERE expires<?").run(now()), 3600e3).unref();

// ---------- Капча ----------
async function verifyCaptcha(token, ip) {
  if (!CAPTCHA_ON) return true;
  token = String(token || "");
  if (!token || token.length > 4096) return false;
  try {
    if (CAPTCHA.provider === "yandex") {
      const r = await fetch("https://smartcaptcha.yandexcloud.net/validate", {
        method: "POST", signal: AbortSignal.timeout(6000), headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret: CAPTCHA.secret, token, ip: ip || "" })
      }).then(r => r.json());
      return r.status === "ok";
    }
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", signal: AbortSignal.timeout(6000), headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: CAPTCHA.secret, response: token, remoteip: ip || "" })
    }).then(r => r.json());
    return r.success === true;
  } catch (e) {
    console.warn("[капча] сервис не ответил:", e.message);
    return false;
  }
}
// Пройденная капча действует 12 часов для этой сессии
app.post("/api/captcha", needUser, limit("captcha", 30, 600e3), async (req, res) => {
  if (!(await verifyCaptcha(req.body.token, req.ip))) return res.status(400).json({ error: "Капча не пройдена, попробуй ещё раз" });
  q("UPDATE sessions SET captcha_until=? WHERE token=?").run(now() + 12 * 3600e3, req.sid);
  res.json({ ok: true });
});

// ---------- Голосование ----------
app.post("/api/vote", needUser, limit("vote", 120, 600e3), async (req, res) => {
  if (getSetting("voting_open", "1") !== "1") return res.status(403).json({ error: "Голосование закрыто" });
  const nomId = int(req.body.nominationId), neeId = int(req.body.nomineeId);
  const stage = stageNow();
  const nee = q("SELECT id, finalist FROM nominees WHERE id=? AND nomination_id=?").get(neeId, nomId);
  if (!nee || (stage === 2 && !nee.finalist)) return res.status(404).json({ error: "Номинант не найден" });
  if (!req.captchaOk) return res.status(428).json({ error: "Подтверди, что ты не бот", needCaptcha: true });
  if (req.user.tg_id) {
    const subs = await subscriptions(req.user);
    if (!subs.every(s => s.ok)) return res.status(403).json({ error: "Подпишись на спонсоров", needSubs: true, channels: subs });
  } else if (!req.user.dev && getSetting("require_tg", "0") === "1") {
    return res.status(403).json({ error: "Для голосования войди через Telegram", needTelegram: true });
  }
  if (req.user.banned) return res.status(403).json({ error: "Голоса с этого аккаунта не принимаются. Напиши в поддержку, если это ошибка." });
  q(`INSERT INTO votes(user_id,nomination_id,nominee_id,created_at,stage,ip_hash) VALUES(?,?,?,?,?,?)
     ON CONFLICT(user_id,nomination_id,stage) DO UPDATE SET nominee_id=excluded.nominee_id, created_at=excluded.created_at, ip_hash=excluded.ip_hash`)
    .run(req.user.id, nomId, neeId, now(), stage, ipHash(req.ip));
  res.json({ ok: true });
});

// Реклама Kadro зашита в код сайта (app.js + /promo); тут только счётчик переходов
app.post("/api/promo", limit("promo", 120, 600e3), (req, res) => {
  const place = str(req.body.where, 24).replace(/[^\w-]/g, "");
  if (place) q("INSERT INTO promo_clicks(place,at) VALUES(?,?)").run(place, now());
  res.json({ ok: true });
});
// Розыгрыш: условия — перейти по ссылкам спонсоров (скачать/подписаться). Проверить подписку на YouTube и скачивание
// сайт не может, поэтому засчитываем переход по кнопке, а у победителя подписки проверяют вручную.
function tgLink(sp) {
  const tg = String(sp.tg || "").replace(/^@/, "").trim() || (sp.id === kadroId() ? "kadroOffical" : "");
  return tg && /^[A-Za-z0-9_]{4,32}$/.test(tg) ? "https://t.me/" + tg : sp.url;
}
function gwTasks(gw) {
  const ids = Array.isArray(gw.tasks) ? gw.tasks.map(int).filter(Boolean) : [];
  if (!ids.length) return [];
  const all = q("SELECT * FROM sponsors").all();
  return ids.map(id => all.find(x => x.id === id)).filter(Boolean);
}
app.post("/api/giveaway/task", needUser, limit("gw-task", 60, 600e3), (req, res) => {
  const sid = int(req.body.sponsorId);
  if (!gwTasks(jsonSetting("giveaway", {})).some(x => x.id === sid)) return res.status(400).json({ error: "Нет такого условия" });
  q("INSERT OR IGNORE INTO giveaway_tasks_done(user_id,sponsor_id,at) VALUES(?,?,?)").run(req.user.id, sid, now());
  res.json({ ok: true });
});
app.post("/api/giveaway/join", needUser, limit("giveaway", 20, 600e3), (req, res) => {
  const gw = jsonSetting("giveaway", {});
  if (!gw.on) return res.status(404).json({ error: "Розыгрыша сейчас нет" });
  if (getSetting("giveaway_winner", "")) return res.status(403).json({ error: "Розыгрыш уже завершён" });
  const left = gwTasks(gw).filter(sp => !q("SELECT 1 FROM giveaway_tasks_done WHERE user_id=? AND sponsor_id=?").get(req.user.id, sp.id));
  if (left.length) return res.status(400).json({ error: "Сначала выполни условия: " + left.map(x => x.name).join(", "), needTasks: true });
  // ник в Telegram — по нему у победителя проверяют подписки (в списке подписчиков / заявок канала)
  const tg = String(req.body.tg || "").trim().replace(/^https?:\/\/(www\.)?t\.me\//i, "").replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{4,32}$/.test(tg)) return res.status(400).json({ error: "Укажи свой ник в Telegram (например, @nick) — по нему проверим подписки у победителя", needTg: true });
  if (!req.captchaOk) return res.status(428).json({ error: "Подтверди, что ты не бот", needCaptcha: true });
  q("INSERT INTO giveaway_entries(user_id,created_at,tg) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET tg=excluded.tg").run(req.user.id, now(), tg);
  res.json({ ok: true });
});

// Событие в календарь (.ics) — кнопка «Напомнить о трансляции»
app.get("/event.ics", (req, res) => {
  const at = Date.parse(getSetting("event_at", ""));
  if (!at) return res.status(404).send("Дата церемонии ещё не назначена");
  const f = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const esc = (v) => String(v).replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const title = getSetting("event_title", "Церемония MineSlay"), url = getSetting("stream_url", "") || PUBLIC_URL;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MineSlay//RU", "BEGIN:VEVENT",
    "UID:ceremony-" + at + "@mineslay", "DTSTAMP:" + f(now()), "DTSTART:" + f(at), "DTEND:" + f(at + 3 * 3600e3),
    "SUMMARY:" + esc(title), "DESCRIPTION:" + esc("Трансляция: " + url), "URL:" + url,
    "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:" + esc(title), "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=mineslay.ics");
  res.send(ics);
});

app.post("/api/suggest", needUser, limit("suggest", 15, 3600e3), (req, res) => {
  const nomId = int(req.body.nominationId);
  if (!q("SELECT id FROM nominations WHERE id=?").get(nomId)) return res.status(400).json({ error: "Выбери номинацию" });
  const mc = str(req.body.mc, 32), yt = safeUrl(req.body.yt), comment = str(req.body.comment, 500);
  const name = str(req.body.name, 64) || mc;
  if (!name) return res.status(400).json({ error: "Укажи ник в Minecraft" });
  if (!yt) return res.status(400).json({ error: "Укажи ссылку на канал или соцсеть" });
  if (!req.captchaOk) return res.status(428).json({ error: "Подтверди, что ты не бот", needCaptcha: true });
  if (req.user.banned || q("SELECT 1 FROM suggest_bans WHERE ip=?").get(req.ip || "")) return res.status(403).json({ error: "Заявки с этого аккаунта не принимаются" });
  // Антиспам: один аккаунт может предложить конкретного человека только ОДИН раз на весь сайт
  // (в любую номинацию). Тот же человек = тот же ник ИЛИ та же ссылка на канал.
  // Другие аккаунты этого человека предложить могут. «Артем»/«Артём», регистр, пробелы, хвосты ссылок (?si=…) не важны
  const nk = (x) => String(x || "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
  const lk = (u) => {
    u = String(u || "").trim(); if (!u) return "";
    try {
      const x = new URL(/^https?:\/\//i.test(u) ? u : "https://" + u);
      const host = x.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
      let path = decodeURIComponent(x.pathname).toLowerCase().replace(/\/+$/, "");
      if (x.searchParams.get("v")) path += "?v=" + x.searchParams.get("v");
      return host + path;
    } catch (e) { return u.toLowerCase(); }
  };
  const keys = [nk(mc), nk(name)].filter(Boolean), link = lk(yt);
  const prev = q(`SELECT s.name, s.mc, s.yt, n.title nom FROM suggestions s LEFT JOIN nominations n ON n.id=s.nomination_id
    WHERE s.user_id=?`).all(req.user.id)
    .find(r => [nk(r.mc), nk(r.name)].some(k => k && keys.includes(k)) || (link && lk(r.yt) === link));
  if (prev) return res.status(409).json({ error: "Ты уже предлагал этого человека" + (prev.nom ? " (в номинацию «" + prev.nom + "»)" : "") + ". Одного человека можно предложить только один раз." });
  const pending = q("SELECT COUNT(*) c FROM suggestions WHERE user_id=? AND status='new'").get(req.user.id).c;
  if (pending >= 20) return res.status(429).json({ error: "У тебя уже много заявок на проверке" });
  q("INSERT INTO suggestions(user_id,nomination_id,name,mc,yt,comment,created_at,ip) VALUES(?,?,?,?,?,?,?,?)")
    .run(req.user.id, nomId, name, mc, yt, comment, now(), req.ip || "");
  res.json({ ok: true });
});

// ---------- Админка ----------
const sameSecret = (a, b) => crypto.timingSafeEqual(crypto.createHash("sha256").update(String(a)).digest(), crypto.createHash("sha256").update(String(b)).digest());
// Защита входа в админку: 10 неверных попыток с одного адреса — этот адрес больше никогда не войдёт в админку
// (сам сайт для него работает). Снять бан — в админке («Проверка голосов» → «Блокировки входа») или с самого ноута: http://localhost:3000/admin
const ADMIN_MAX_FAILS = 10;
const isLocal = (ip) => /^(::1|127\.|::ffff:127\.)/.test(ip || "");
const adminBanned = (ip) => !isLocal(ip) && !!(q("SELECT banned FROM admin_bans WHERE ip=?").get(ip) || {}).banned;
function adminFail(ip, login) {
  if (isLocal(ip)) return ADMIN_MAX_FAILS; // с самого ноутбука не блокируем
  q("INSERT INTO admin_bans(ip,fails,last_at,last_login) VALUES(?,1,?,?) ON CONFLICT(ip) DO UPDATE SET fails=fails+1, last_at=excluded.last_at, last_login=excluded.last_login").run(ip, now(), String(login).slice(0, 32));
  const r = q("SELECT fails FROM admin_bans WHERE ip=?").get(ip);
  if (r.fails >= ADMIN_MAX_FAILS) { q("UPDATE admin_bans SET banned=1 WHERE ip=?").run(ip); console.log(`[админка] адрес ${ip} заблокирован навсегда после ${r.fails} ошибок`); }
  return Math.max(0, ADMIN_MAX_FAILS - r.fails);
}
// Проверка логина/пароля админа. Возвращает имя админа или null.
function adminCheck(login, pass) {
  login = String(login || "").trim().toLowerCase();
  if (ADMIN_USERS.length) {
    const u = ADMIN_USERS.find(x => x.name.toLowerCase() === login);
    const ok = sameSecret(pass, u ? u.pass : crypto.randomBytes(16).toString("hex")); // сравниваем всегда — одинаковое время ответа
    return u && ok ? u.title : null;
  }
  return ADMIN_PASSWORD && sameSecret(pass, ADMIN_PASSWORD) ? "Админ" : null;
}
const isAdminLogin = (login) => ADMIN_USERS.some(x => x.name.toLowerCase() === String(login || "").trim().toLowerCase());
// Владелец сайта: только он управляет другими админами и закреплённым Kadro
const OWNER_LOGIN = String(process.env.OWNER_LOGIN || "11111").trim().toLowerCase();
const disabledAdmins = () => { try { return (JSON.parse(getSetting("admins_disabled", "[]")) || []).map(x => String(x).toLowerCase()); } catch { return []; } };
const kadroId = () => int(getSetting("kadro_id", "0"));
function kadroFirst(list) { const k = kadroId(); return list.filter(x => x.id === k).concat(list.filter(x => x.id !== k)); }
function adminLoginDo(req, res, login, pass) {
  if (adminBanned(req.ip)) { console.log(`[админка] попытка с заблокированного адреса ${req.ip}`); return res.status(403).json({ error: "Вход в админку с этого адреса заблокирован" }); }
  if (!ADMIN_USERS.length && !ADMIN_PASSWORD) return res.status(403).json({ error: "Вход в админку не настроен — запусти MineSlay.bat на сервере" });
  const who = adminCheck(login, pass);
  if (!who) {
    const left = adminFail(req.ip, login);
    console.log(`[админка] неудачный вход: «${String(login).slice(0, 32)}» с ${req.ip}, осталось попыток: ${left}`);
    // пауза, чтобы подбор шёл медленно
    return setTimeout(() => res.status(403).json({ error: left ? "Неверный логин или пароль" : "Вход в админку с этого адреса заблокирован" }), 1500);
  }
  const lc = String(login || "").trim().toLowerCase(), owner = lc === OWNER_LOGIN;
  if (!owner && disabledAdmins().includes(lc)) {
    console.log(`[админка] вход отключённого аккаунта «${lc}» с ${req.ip}`);
    return res.status(403).json({ error: "Вход в админку для этого аккаунта временно отключён владельцем сайта" });
  }
  q("UPDATE admin_bans SET fails=0 WHERE ip=? AND banned=0").run(req.ip);
  console.log(`[админка] вход: ${who}${owner ? " (владелец)" : ""} с ${req.ip}`);
  if (req.sid) q("UPDATE sessions SET admin=1, admin_name=?, owner=? WHERE token=?").run(who, owner ? 1 : 0, req.sid);
  else startSession(res, null, true, who, owner);
  res.json({ ok: true, name: who, admin: true });
}
app.post("/api/admin/login", limit("admin", 20, 900e3), (req, res) => adminLoginDo(req, res, req.body.login, String(req.body.password || "").slice(0, 128)));

const admin = express.Router();
admin.use(needAdmin);

// ---------- журнал действий админов: кто, что и когда поменял ----------
db.exec("CREATE TABLE IF NOT EXISTS admin_log(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT DEFAULT '', ip TEXT DEFAULT '', what TEXT NOT NULL)");
const LOG_T = { nominee: ["nominees", "name"], nomination: ["nominations", "title"], group: ["groups_", "title"], sponsor: ["sponsors", "name"], user: ["users", "name"], suggestion: ["suggestions", "name"] };
function logName(kind, id) {
  const t = LOG_T[kind]; if (!t) return "#" + id;
  try { const r = q(`SELECT ${t[1]} v FROM ${t[0]} WHERE id=?`).get(int(id)); return r ? `«${r.v}»` : "#" + id; } catch { return "#" + id; }
}
function nomOf(neeId) { const r = q("SELECT n.title t FROM nominees x JOIN nominations n ON n.id=x.nomination_id WHERE x.id=?").get(int(neeId)); return r ? ` (${r.t})` : ""; }
const short = (v) => {
  let s = String(v == null ? "" : v);
  if (/^\/(noms|uploads)\/|^[0-9a-f]{24}\.(png|jpe?g|webp)$/.test(s)) s = /^\/noms\//.test(s) ? "кубок " + s.replace(/^.*\/|\.\w+$/g, "") : "своя картинка";
  return s.length > 60 ? s.slice(0, 57) + "…" : s;
};
function logLabel(req) {
  const p = req.path, b = req.body || {}, M = req.method;
  let m;
  const diff = (row, keys, names) => keys.filter(k => b[k] != null && String(b[k]) !== String(row[k] == null ? "" : row[k]))
    .map(k => `${names[k] || k}: ${short(row[k]) || "—"} → ${short(b[k]) || "—"}`).join("; ");
  if ((m = p.match(/^\/nominee\/(\d+)$/))) {
    const row = q("SELECT * FROM nominees WHERE id=?").get(int(m[1])) || {};
    if (M === "DELETE") return `Удалён номинант ${logName("nominee", m[1])}${nomOf(m[1])}`;
    const d = diff(row, ["name", "mc", "yt"], { name: "имя", mc: "ник MC", yt: "ссылка" });
    return d ? `Номинант ${logName("nominee", m[1])}${nomOf(m[1])} — ${d}` : "";
  }
  if ((m = p.match(/^\/nominee\/(\d+)\/(image|skin|finalist|move)$/))) {
    const who = logName("nominee", m[1]) + nomOf(m[1]);
    if (m[2] === "image") return M === "DELETE" ? `Убрано фото у ${who}` : `Новое фото у ${who}`;
    if (m[2] === "skin") return `Скин по нику у ${who}`;
    if (m[2] === "finalist") return `${b.finalist ? "В финал" : "Из финала"}: ${who}`;
    if (m[2] === "move") { const to = q("SELECT title FROM nominations WHERE id=?").get(int(b.nominationId)); return `Перенесён ${who} → «${to ? to.title : "?"}»`; }
  }
  if (p === "/nominee") { const n = q("SELECT title FROM nominations WHERE id=?").get(int(b.nominationId)); return `Добавлен номинант «${short(b.name)}» в «${n ? n.title : "?"}»`; }
  if ((m = p.match(/^\/nomination\/(\d+)(\/icon)?$/))) {
    const name = logName("nomination", m[1]);
    if (m[2]) return `Загружена своя иконка номинации ${name}`;
    if (M === "DELETE") return `Удалена номинация ${name}`;
    const row = q("SELECT * FROM nominations WHERE id=?").get(int(m[1])) || {};
    const rb = { ...b }; if (b.groupId != null) rb.group_id = b.groupId;
    const d = diff(row, ["title", "icon", "descr"], { title: "название", icon: "иконка", descr: "подпись" }) +
      (rb.group_id != null && int(rb.group_id) !== row.group_id ? `; группа → ${logName("group", rb.group_id)}` : "");
    return d ? `Номинация ${name} — ${d.replace(/^; /, "")}` : "";
  }
  if (p === "/nomination") return `Создана номинация «${short(b.title)}»`;
  if ((m = p.match(/^\/group\/(\d+)$/))) return M === "DELETE" ? `Удалена группа ${logName("group", m[1])}` : `Изменена группа ${logName("group", m[1])}`;
  if (p === "/group") return `Создана группа «${short(b.title)}»`;
  if ((m = p.match(/^\/suggestion\/(\d+)\/ban$/))) return `Бан автора заявки ${logName("suggestion", m[1])}${b.ip ? " + блок заявок с его адреса" : ""}`;
  if (p === "/suggestions/dedupe") return "Убраны повторы в заявках";
  if (p === "/suggest-bans") return "Сняты все блоки заявок по адресам";
  if ((m = p.match(/^\/suggestion\/(\d+)\/?(approve|reject)?$/))) return `Заявка ${logName("suggestion", m[1])}: ${m[2] === "approve" ? "одобрена" : m[2] === "reject" ? "отклонена" : "удалена"}`;
  if ((m = p.match(/^\/sponsor\/(\d+)\/?(image|banner)?$/))) {
    const s = logName("sponsor", m[1]);
    if (m[2]) return `${M === "DELETE" ? "Убран" : "Новый"} ${m[2] === "image" ? "логотип" : "баннер"} спонсора ${s}`;
    return M === "DELETE" ? `Удалён спонсор ${s}` : `Изменён спонсор ${s}`;
  }
  if (p === "/sponsor") return `Добавлен спонсор «${short(b.name)}»`;
  if ((m = p.match(/^\/user\/(\d+)\/(ban|jury|admin)$/))) { const on = m[2] === "ban" ? b.banned : b[m[2]]; return `${{ ban: "Блокировка", jury: "Жюри", admin: "Права админа" }[m[2]]}: ${logName("user", m[1])} — ${on ? "да" : "снято"}`; }
  if (p === "/user/ban-many") return `Заблокировано аккаунтов: ${(b.ids || []).length}`;
  if (p === "/stage") return b.stage == 2 ? "Переход в финал (2 этап)" : "Возврат к 1 этапу";
  if (p === "/settings") return b.votingOpen != null ? (b.votingOpen ? "Голосование открыто" : "Голосование закрыто") : "Изменены настройки: " + Object.keys(b).join(", ");
  if (p === "/site") return "Настройки сайта: " + Object.keys(b).map(k => ({ jury_weight: "вес жюри", results_public: "показ победителей", event_at: "дата церемонии", about_slides: "слайды «О премии»", giveaway: "розыгрыш" }[k] || k)).join(", ");
  if (p === "/giveaway/draw") return "Розыгрыш: выбран победитель";
  if (p === "/giveaway/reset") return "Розыгрыш сброшен";
  if (p === "/skins/fetch-all") return "Подтянуты скины всем без картинки";
  if (p === "/default-figure") return "Изменена фигурка по умолчанию";
  if (p === "/backup") return "Сделана резервная копия базы";
  if (p === "/owner/admin") return `Владелец: вход в админку для ${short(b.login)} — ${b.disabled ? "отключён" : "включён"}`;
  if (p === "/owner/kick") return "Владелец: выкинул всех из админки и снял выданные права";
  if (p === "/owner/user-admins") return `Владелец: админы через аккаунты — ${b.off ? "запрещены" : "разрешены"}`;
  if (p === "/reorder") return `Изменён порядок: ${b.kind === "nominations" ? "номинации" : "номинанты"}${b.kind === "nominees" && b.ids && b.ids[0] ? nomOf(b.ids[0]) : ""}`;
  if ((m = p.match(/^\/bans\/(.+)$/))) return `Снят блок входа в админку для ${decodeURIComponent(m[1])}`;
  return `${M} ${p}`;
}
admin.use((req, res, next) => {
  if (req.method === "GET" || req.path === "/login") return next();
  let what = ""; try { what = logLabel(req); } catch (e) { what = `${req.method} ${req.path}`; }
  res.on("finish", () => {
    if (res.statusCode >= 400 || !what) return;
    try {
      q("INSERT INTO admin_log(at,who,ip,what) VALUES(?,?,?,?)").run(now(), req.adminName || "админ", req.ip || "", what.slice(0, 500));
      if (Math.random() < 0.02) q("DELETE FROM admin_log WHERE id < (SELECT MAX(id) - 5000 FROM admin_log)").run();
    } catch {}
  });
  next();
});
admin.get("/log", (req, res) => {
  const who = str(req.query.who, 40);
  res.json(who ? q("SELECT at,who,what FROM admin_log WHERE who=? ORDER BY id DESC LIMIT 500").all(who) : q("SELECT at,who,what FROM admin_log ORDER BY id DESC LIMIT 500").all());
});

// ---------- статистика по дням (время московское) ----------
const MSK = "date(created_at/1000 + 3*3600, 'unixepoch')";
admin.get("/stats", (req, res) => {
  const stage = stageNow(), since = now() - 45 * 86400e3;
  const votes = q(`SELECT ${MSK} d, COUNT(*) c FROM votes WHERE created_at>=? GROUP BY d ORDER BY d`).all(since);
  const users = q(`SELECT ${MSK} d, COUNT(*) c FROM users WHERE created_at>=? GROUP BY d ORDER BY d`).all(since);
  const byNom = q(`SELECT n.title t, COUNT(v.user_id) c FROM nominations n LEFT JOIN votes v ON v.nomination_id=n.id AND v.stage=?
    JOIN groups_ g ON g.id=n.group_id GROUP BY n.id ORDER BY c DESC, g.sort, n.sort`).all(stage);
  const day = 86400e3;
  res.json({
    votes, users, byNom,
    last24: { votes: q("SELECT COUNT(*) c FROM votes WHERE created_at>=?").get(now() - day).c, users: q("SELECT COUNT(*) c FROM users WHERE created_at>=?").get(now() - day).c },
    avgPerVoter: (() => { const r = q("SELECT COUNT(*) c, COUNT(DISTINCT user_id) u FROM votes WHERE stage=?").get(stage); return r.u ? Math.round(r.c / r.u * 10) / 10 : 0; })(),
    noms: q("SELECT COUNT(*) c FROM nominations").get().c,
    giveaway: q("SELECT COUNT(*) c FROM giveaway_entries").get().c,
    promo: { total: q("SELECT COUNT(*) c FROM promo_clicks").get().c, day: q("SELECT COUNT(*) c FROM promo_clicks WHERE at>=?").get(now() - 86400e3).c,
      byPlace: q("SELECT place p, COUNT(*) c FROM promo_clicks GROUP BY place ORDER BY c DESC").all() }
  });
});

// ---------- порядок номинантов и номинаций, перенос номинанта ----------
admin.post("/reorder", (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(int).filter(Boolean).slice(0, 300);
  const table = req.body.kind === "nominations" ? "nominations" : req.body.kind === "nominees" ? "nominees" : "";
  if (!table || !ids.length) return res.status(400).json({ error: "Нечего сортировать" });
  tx(() => ids.forEach((id, i) => q(`UPDATE ${table} SET sort=? WHERE id=?`).run(i + 1, id)));
  res.json({ ok: true });
});
admin.post("/nominee/:id/move", (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  const to = int(req.body.nominationId);
  if (!n) return res.status(404).json({ error: "Нет такого" });
  if (!q("SELECT id FROM nominations WHERE id=?").get(to)) return res.status(400).json({ error: "Нет такой номинации" });
  if (to === n.nomination_id) return res.json({ ok: true });
  const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM nominees WHERE nomination_id=?").get(to).s;
  let dropped = 0;
  tx(() => {
    dropped = q("DELETE FROM votes WHERE nominee_id=?").run(n.id).changes; // голоса были за другую номинацию — они больше не к месту
    q("UPDATE nominees SET nomination_id=?, sort=? WHERE id=?").run(to, sort, n.id);
  });
  res.json({ ok: true, dropped });
});

// ---------- итоги в Excel (.xlsx без сторонних библиотек) ----------
const CRC_T = (() => { const t = new Int32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function zip(files) {
  const zl = require("zlib"), parts = [], cd = []; let off = 0;
  for (const [name, data] of files) {
    const raw = Buffer.from(data, "utf8"), comp = zl.deflateRawSync(raw), nm = Buffer.from(name, "utf8"), crc = crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, comp); cd.push(ch, nm); off += 30 + nm.length + comp.length;
  }
  const cdb = Buffer.concat(cd), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cdb.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdb, end]);
}
function xlsx(sheets) {
  const x = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  const col = i => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const sheetXml = (sh) => {
    const rows = [sh.head, ...sh.rows].map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
      const ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : (sh.pct && sh.pct.includes(ci) ? ' s="2"' : "");
      return typeof v === "number" && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v == null ? "" : v)}</t></is></c>`;
    }).join("") + "</row>").join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData>` +
      (sh.rows.length ? `<autoFilter ref="A1:${col(sh.head.length - 1)}${sh.rows.length + 1}"/>` : "") + `</worksheet>`;
  };
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0&quot;%&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2F5D4A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])
  ];
  return zip(files);
}
admin.get("/export.xlsx", (req, res) => {
  const stage = stageNow(), t = tally(stage);
  const rows = q(`SELECT g.title grp, n.id nid, n.title nomination, x.id, x.name nominee, x.mc, x.yt, x.finalist FROM nominees x
    JOIN nominations n ON n.id=x.nomination_id JOIN groups_ g ON g.id=n.group_id ORDER BY g.sort, n.sort, x.sort`).all();
  const byNom = {};
  rows.forEach(r => { const s = t[r.id] || { aud: 0, jury: 0, score: 0 }; r.aud = s.aud; r.jury = s.jury; r.score = Math.round(s.score * 1000) / 10; (byNom[r.nid] = byNom[r.nid] || []).push(r); });
  Object.values(byNom).forEach(l => l.slice().sort((a, b) => b.score - a.score || b.aud - a.aud).forEach((r, i) => { r.place = i + 1; }));
  const res1 = rows.map(r => [r.grp, r.nomination, r.place, r.nominee, r.mc || "", r.finalist ? "да" : "", r.aud, r.jury, r.score, r.yt || ""]);
  const win = Object.values(byNom).map(l => l.find(r => r.place === 1)).filter(Boolean).map(r => [r.nomination, r.nominee, r.aud, r.jury, r.score]);
  const days = {}, put = (k, d, c) => { (days[d] = days[d] || { v: 0, u: 0 })[k] = c; };
  q(`SELECT ${MSK} d, COUNT(*) c FROM votes GROUP BY d`).all().forEach(r => put("v", r.d, r.c));
  q(`SELECT ${MSK} d, COUNT(*) c FROM users GROUP BY d`).all().forEach(r => put("u", r.d, r.c));
  const dayRows = Object.keys(days).sort().map(d => [d.split("-").reverse().join("."), days[d].u, days[d].v]);
  const buf = xlsx([
    { name: "Итоги", head: ["Группа", "Номинация", "Место", "Номинант", "Ник MC", "Финалист", "Голоса зрителей", "Голоса жюри", "Итог", "Ссылка"], rows: res1, widths: [24, 28, 8, 30, 18, 10, 16, 13, 10, 40], pct: [8] },
    { name: "Лидеры", head: ["Номинация", "Лидер", "Голоса зрителей", "Голоса жюри", "Итог"], rows: win, widths: [30, 30, 16, 13, 10], pct: [4] },
    { name: "По дням", head: ["Дата (МСК)", "Новых пользователей", "Голосов"], rows: dayRows, widths: [14, 20, 12] }
  ]);
  const stamp = new Date(now() + 3 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})(\d{4})$/, "$1-$2");
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename=mineslay-itogi-${stamp}.xlsx`);
  res.send(buf);
});

admin.get("/bans", (req, res) => res.json(q("SELECT ip, fails, banned, last_at, last_login FROM admin_bans WHERE fails>0 OR banned=1 ORDER BY banned DESC, last_at DESC LIMIT 200").all()));
admin.delete("/bans/:ip", (req, res) => { q("DELETE FROM admin_bans WHERE ip=?").run(String(req.params.ip)); res.json({ ok: true }); });
admin.get("/overview", (req, res) => {
  const st = publicState(req);
  // в админке видны все номинанты (и не финалисты тоже)
  const stage = stageNow(), t = tally(stage);
  const all = q("SELECT * FROM nominees ORDER BY sort,id").all();
  st.groups.forEach(g => g.nominations.forEach(n => {
    n.nominees = all.filter(x => x.nomination_id === n.id).map(x => {
      const r = t[x.id] || { aud: 0, jury: 0, score: 0 };
      return { id: x.id, name: x.name, mc: x.mc, yt: x.yt, ...imgOut(x), finalist: !!x.finalist, votes: r.aud, jury: r.jury, score: Math.round(r.score * 1000) / 10 };
    });
    n.totalVotes = n.nominees.reduce((a, x) => a + x.votes + x.jury, 0);
  }));
  st.sponsorsFull = kadroFirst(q("SELECT * FROM sponsors ORDER BY sort,id").all()).map(s => ({ ...s, imgUrl: imgUrl(s.img), bannerUrl: s.banner ? imgUrl(s.banner) : "", locked: s.id === kadroId() && !req.isOwner, kadro: s.id === kadroId() }));
  st.isOwner = !!req.isOwner;
  st.suggestions = q(`SELECT s.id, s.user_id, s.nomination_id, s.name, s.mc, s.yt, s.comment, s.status, s.created_at,
      n.title nomination, u.name user_name, u.username user_username, u.via user_via, u.banned user_banned,
      CASE WHEN s.ip='' THEN 0 ELSE (SELECT COUNT(*) FROM suggestions s2 WHERE s2.ip=s.ip AND s2.status='new') END same_ip,
      CASE WHEN s.ip='' THEN 0 ELSE (SELECT COUNT(DISTINCT s3.user_id) FROM suggestions s3 WHERE s3.ip=s.ip) END ip_accounts,
      EXISTS(SELECT 1 FROM suggest_bans b WHERE b.ip=s.ip AND s.ip<>'') ip_banned
    FROM suggestions s LEFT JOIN nominations n ON n.id=s.nomination_id LEFT JOIN users u ON u.id=s.user_id
    ORDER BY s.status='new' DESC, s.created_at DESC LIMIT 500`).all();
  st.suggestBans = q("SELECT COUNT(*) c FROM suggest_bans").get().c;
  st.byVia = q("SELECT COALESCE(NULLIF(via,''),'telegram') via, COUNT(*) c FROM users GROUP BY 1 ORDER BY 2 DESC").all();
  st.site = {
    event_at: getSetting("event_at", ""), event_title: getSetting("event_title", ""), stream_url: getSetting("stream_url", ""),
    support_url: getSetting("support_url", ""), tg_url: getSetting("tg_url", ""), vk_url: getSetting("vk_url", ""), yt_url: getSetting("yt_url", ""),
    jury_weight: Number(getSetting("jury_weight", "30")), results_public: getSetting("results_public", "0") === "1",
    about_slides: jsonSetting("about_slides", []), giveaway: jsonSetting("giveaway", {}),
    giveaway_winner: getSetting("giveaway_winner", ""), giveaway_winner_tg: getSetting("giveaway_winner_tg", ""), giveaway_count: q("SELECT COUNT(*) c FROM giveaway_entries").get().c
  };
  st.stats = {
    users: q("SELECT COUNT(*) c FROM users").get().c,
    voters: q("SELECT COUNT(DISTINCT user_id) c FROM votes WHERE stage=?").get(stage).c,
    votes: q("SELECT COUNT(*) c FROM votes WHERE stage=?").get(stage).c,
    jury: q("SELECT COUNT(*) c FROM users WHERE jury=1").get().c,
    newSuggestions: q("SELECT COUNT(*) c FROM suggestions WHERE status='new'").get().c
  };
  st.adminName = req.adminName || "Админ"; st.adminLogins = ADMIN_USERS.map(u => u.title);
  res.json(st);
});

// ---------- панель владельца ----------
const needOwner = (req, res, next) => req.isOwner ? next() : res.status(403).json({ error: "Только для владельца сайта" });
admin.get("/owner", needOwner, (req, res) => {
  const dis = disabledAdmins();
  res.json({
    admins: ADMIN_USERS.map(u => ({ login: u.name, title: u.title, owner: u.name.toLowerCase() === OWNER_LOGIN, disabled: dis.includes(u.name.toLowerCase()),
      online: q("SELECT COUNT(*) c FROM sessions WHERE admin=1 AND admin_name=? AND expires>?").get(u.title, now()).c })),
    userAdmins: q("SELECT id, name, email FROM users WHERE admin=1").all(),
    userAdminsOff: getSetting("user_admins_off", "0") === "1",
    sessions: q("SELECT COUNT(*) c FROM sessions WHERE admin=1 AND owner=0 AND expires>?").get(now()).c
  });
});
admin.post("/owner/admin", needOwner, (req, res) => {
  const lc = str(req.body.login, 40).toLowerCase();
  if (!ADMIN_USERS.some(u => u.name.toLowerCase() === lc) || lc === OWNER_LOGIN) return res.status(400).json({ error: "Нет такого админа" });
  const dis = disabledAdmins().filter(x => x !== lc); if (req.body.disabled) dis.push(lc);
  setSetting("admins_disabled", JSON.stringify(dis));
  if (req.body.disabled) { const u = ADMIN_USERS.find(x => x.name.toLowerCase() === lc); q("DELETE FROM sessions WHERE admin=1 AND owner=0 AND admin_name=?").run(u.title); }
  res.json({ ok: true });
});
admin.post("/owner/kick", needOwner, (req, res) => {
  const n = q("DELETE FROM sessions WHERE admin=1 AND owner=0").run().changes;
  const u = q("UPDATE users SET admin=0 WHERE admin=1").run().changes;
  setSetting("user_admins_off", "1");
  res.json({ ok: true, sessions: n, users: u });
});
admin.post("/owner/user-admins", needOwner, (req, res) => { setSetting("user_admins_off", req.body.off ? "1" : "0"); res.json({ ok: true }); });

// Этапы: при переходе в финал двое лучших каждой номинации становятся финалистами
admin.post("/stage", (req, res) => {
  const to = int(req.body.stage) === 2 ? 2 : 1;
  if (to === 2 && req.body.auto) {
    const t = tally(1);
    tx(() => {
      q("SELECT id FROM nominations").all().forEach(n => {
        const list = q("SELECT id FROM nominees WHERE nomination_id=?").all(n.id)
          .map(x => ({ id: x.id, sc: (t[x.id] || {}).score || 0 })).sort((a, b) => b.sc - a.sc);
        q("UPDATE nominees SET finalist=0 WHERE nomination_id=?").run(n.id);
        list.slice(0, 2).forEach(x => q("UPDATE nominees SET finalist=1 WHERE id=?").run(x.id));
      });
    });
  }
  setSetting("stage", String(to));
  res.json({ ok: true });
});
admin.post("/nominee/:id/finalist", (req, res) => {
  q("UPDATE nominees SET finalist=? WHERE id=?").run(req.body.finalist ? 1 : 0, int(req.params.id));
  res.json({ ok: true });
});

// Жюри
admin.get("/users", (req, res) => {
  const s = "%" + str(req.query.q, 64).toLowerCase() + "%";
  res.json(q(`SELECT u.id, u.name, u.username, u.via, u.jury, u.admin, u.email, u.tg_id, u.created_at,
      (SELECT COUNT(*) FROM votes v WHERE v.user_id=u.id) votes
    FROM users u WHERE lower(u.name) LIKE ? OR lower(u.username) LIKE ? OR lower(u.email) LIKE ? OR u.id IN (SELECT user_id FROM identities WHERE lower(pid) LIKE ?)
    ORDER BY u.admin DESC, u.jury DESC, u.created_at DESC LIMIT 100`).all(s, s, s, s)
    .map(u => ({ ...u, fixedAdmin: !!(u.email && ADMIN_EMAILS.includes(u.email)) || !!(u.tg_id && ADMIN_TG_IDS.includes(String(u.tg_id))), tg_id: undefined })));
});
// выдать/забрать админку (себя снять нельзя — чтобы случайно не потерять доступ)
admin.post("/user/:id/admin", (req, res) => {
  if (!req.isOwner) return res.status(403).json({ error: "Выдавать права админа может только владелец сайта" });
  const id = int(req.params.id);
  if (!req.body.admin && req.user && req.user.id === id) return res.status(400).json({ error: "Себя снять нельзя" });
  q("UPDATE users SET admin=? WHERE id=?").run(req.body.admin ? 1 : 0, id);
  res.json({ ok: true });
});
admin.post("/user/:id/jury", (req, res) => {
  q("UPDATE users SET jury=? WHERE id=?").run(req.body.jury ? 1 : 0, int(req.params.id));
  res.json({ ok: true });
});

// Настройки сайта
admin.post("/site", (req, res) => {
  const b = req.body || {};
  ["event_title", "stream_url", "support_url", "tg_url", "vk_url", "yt_url"].forEach(k => {
    if (b[k] != null) setSetting(k, k === "event_title" ? str(b[k], 100) : safeUrl(b[k]));
  });
  if (b.event_at != null) { const t = Date.parse(b.event_at); setSetting("event_at", t ? new Date(t).toISOString() : ""); }
  if (b.jury_weight != null) setSetting("jury_weight", String(Math.min(100, Math.max(0, int(b.jury_weight)))));
  if (b.results_public != null) setSetting("results_public", b.results_public ? "1" : "0");
  if (Array.isArray(b.about_slides)) setSetting("about_slides", JSON.stringify(b.about_slides.slice(0, 12).map(x => ({ title: str(x.title, 80), text: str(x.text, 600) })).filter(x => x.title || x.text)));
  if (b.giveaway && typeof b.giveaway === "object") {
    const old = jsonSetting("giveaway", {});
    setSetting("giveaway", JSON.stringify({ on: !!b.giveaway.on, title: str(b.giveaway.title, 100), text: str(b.giveaway.text, 600), prize: str(b.giveaway.prize, 200),
      tasks: (() => { let t = Array.isArray(b.giveaway.tasks) ? b.giveaway.tasks.map(int).filter(Boolean).slice(0, 10) : (old.tasks || []);
        const k = kadroId(); if (k && !req.isOwner && (old.tasks || []).includes(k) && !t.includes(k)) t = [k].concat(t); return t; })() }));
  }
  res.json({ ok: true });
});

// Розыгрыш
admin.post("/giveaway/draw", (req, res) => {
  const r = q("SELECT u.name, u.username, u.via, e.tg FROM giveaway_entries e JOIN users u ON u.id=e.user_id ORDER BY random() LIMIT 1").get();
  if (!r) return res.status(400).json({ error: "Пока никто не участвует" });
  setSetting("giveaway_winner", r.name + (r.username ? " (@" + r.username + ")" : ""));
  setSetting("giveaway_winner_tg", r.tg || ""); // ник в Telegram — только для админов, на сайте не показываем
  res.json({ ok: true, winner: r });
});
admin.post("/giveaway/reset", (req, res) => {
  setSetting("giveaway_winner", ""); setSetting("giveaway_winner_tg", "");
  if (req.body.clear) q("DELETE FROM giveaway_entries").run();
  res.json({ ok: true });
});

// Номинанты
admin.post("/nominee", (req, res) => {
  const nomId = int(req.body.nominationId), name = str(req.body.name, 64);
  if (!name || !q("SELECT id FROM nominations WHERE id=?").get(nomId)) return res.status(400).json({ error: "Нужны номинация и имя" });
  const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM nominees WHERE nomination_id=?").get(nomId).s;
  const id = q("INSERT INTO nominees(nomination_id,name,mc,yt,sort) VALUES(?,?,?,?,?)").run(nomId, name, str(req.body.mc, 32), safeUrl(req.body.yt), sort).lastInsertRowid;
  res.json({ ok: true, id: Number(id) });
});
admin.patch("/nominee/:id", (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такого" });
  const b = req.body;
  q("UPDATE nominees SET name=?, mc=?, yt=? WHERE id=?").run(
    b.name != null ? (str(b.name, 64) || n.name) : n.name,
    b.mc != null ? str(b.mc, 32) : n.mc,
    b.yt != null ? safeUrl(b.yt) : n.yt, n.id);
  res.json({ ok: true });
});
function removeFile(f) { if (f && !f.startsWith("/")) fs.rm(path.join(UPLOADS, path.basename(f)), { force: true }, () => {}); }
admin.delete("/nominee/:id", (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такого" });
  q("DELETE FROM nominees WHERE id=?").run(n.id);
  removeFile(n.img);
  res.json({ ok: true });
});

// Картинки: data:image/png;base64,...  Скин 64×64 (или 64×32) рисуется как скин, остальное — как портрет
// Размер картинки (PNG/JPEG/WebP) без сторонних библиотек — чтобы отличать квадратные логотипы от рендеров в полный рост
function imageSize(buf) {
  try {
    if (buf[0] === 137 && buf[1] === 80) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) { i++; continue; }
        const mk = buf[i + 1], len = buf.readUInt16BE(i + 2);
        if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + len;
      }
    }
    if (buf.slice(0, 4).toString() === "RIFF") {
      const f = buf.slice(12, 16).toString();
      if (f === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
      if (f === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      if (f === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
    }
  } catch {}
  return null;
}
function saveImage(dataUrl) {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) throw new Error("Нужна картинка PNG, JPG или WebP");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 2 * 1024 * 1024) throw new Error("Файл больше 2 МБ");
  const png = buf.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpg = buf[0] === 0xff && buf[1] === 0xd8;
  const webp = buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP";
  if (!png && !jpg && !webp) throw new Error("Файл не похож на картинку");
  let type = "portrait";
  if (png) { const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20); if (w === 64 && (h === 64 || h === 32)) type = "skin"; }
  else { const sz = imageSize(buf); if (sz && sz.w && Math.abs(sz.w - sz.h) <= sz.w * 0.06) type = "logo"; } // почти квадрат — логотип (сервер/канал)
  if (png && type === "portrait") { const sz = imageSize(buf); if (sz && Math.abs(sz.w - sz.h) <= sz.w * 0.06) type = "logo"; }
  if (type === "portrait") { const sz = imageSize(buf); if (sz && sz.w > sz.h * 1.25) type = "wide"; } // превью ролика 16:9
  const file = crypto.randomBytes(12).toString("hex") + (png ? ".png" : jpg ? ".jpg" : ".webp");
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  return { file, type };
}
admin.post("/nominee/:id/image", (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такого" });
  try {
    const { file, type } = saveImage(req.body.data);
    q("UPDATE nominees SET img=?, img_type=? WHERE id=?").run(file, type, n.id);
    removeFile(n.img);
    res.json({ ok: true, type });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
// ---------- Скины по нику Minecraft (официальные серверы Mojang) ----------
const MOJANG_API = process.env.MOJANG_API || "https://api.mojang.com";
const MOJANG_SESSION = process.env.MOJANG_SESSION || "https://sessionserver.mojang.com";
const SKIN_HOSTS = (process.env.MOJANG_TEXTURE_HOSTS || "textures.minecraft.net").split(",");
const MC_NICK = /^[A-Za-z0-9_]{3,16}$/;
async function fetchSkin(nick) {
  if (!MC_NICK.test(nick)) throw new Error("Ник Minecraft: 3–16 символов, латиница, цифры и _");
  const get = (url) => fetch(url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "MineSlay" } });
  const pr = await get(`${MOJANG_API}/users/profiles/minecraft/${nick}`);
  if (pr.status === 204 || pr.status === 404) throw new Error(`Игрока ${nick} нет (нужна лицензия Minecraft)`);
  if (!pr.ok) throw new Error("Mojang не ответил, попробуй позже");
  const { id, name } = await pr.json();
  const sr = await get(`${MOJANG_SESSION}/session/minecraft/profile/${id}`);
  if (!sr.ok) throw new Error("Mojang не отдал скин, попробуй позже");
  const prop = ((await sr.json()).properties || []).find(p => p.name === "textures");
  const tex = prop ? JSON.parse(Buffer.from(prop.value, "base64").toString()).textures || {} : {};
  if (!tex.SKIN || !tex.SKIN.url) throw new Error(`У ${name} стандартный скин`);
  const u = new URL(tex.SKIN.url);
  if (!SKIN_HOSTS.includes(u.hostname)) throw new Error("Странная ссылка на скин");
  const ir = await get(tex.SKIN.url);
  const buf = Buffer.from(await ir.arrayBuffer());
  if (!ir.ok || buf.length > 200e3) throw new Error("Не удалось скачать скин");
  const { file, type } = saveImage("data:image/png;base64," + buf.toString("base64"));
  if (type !== "skin") { removeFile(file); throw new Error("Скин в неизвестном формате"); }
  return { file, name };
}
function setSkin(n, file, mcName) {
  q("UPDATE nominees SET img=?, img_type='skin', mc=CASE WHEN mc='' THEN ? ELSE mc END WHERE id=?").run(file, mcName, n.id);
  removeFile(n.img);
}
// один номинант: ник из запроса, иначе поле «ник MC», иначе имя
admin.post("/nominee/:id/skin", limit("skin", 60, 600e3), async (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такого" });
  const nick = str(req.body.nick, 16) || n.mc || n.name;
  try { const r = await fetchSkin(nick); setSkin(n, r.file, r.name); res.json({ ok: true, name: r.name }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
// всем номинантам без картинки; одинаковые ники качаются один раз
admin.post("/skins/fetch-all", limit("skin-all", 3, 600e3), async (req, res) => {
  const useNames = !!req.body.useNames;
  const list = q("SELECT * FROM nominees WHERE img='' ORDER BY id").all();
  const cache = {}, done = [], miss = [];
  for (const n of list) {
    const nick = n.mc || (useNames ? n.name : "");
    if (!MC_NICK.test(nick)) continue;
    const key = nick.toLowerCase();
    try {
      if (!(key in cache)) { cache[key] = await fetchSkin(nick).catch(e => ({ err: e.message })); await new Promise(r => setTimeout(r, 150)); }
      const r = cache[key];
      if (r.err) { miss.push(`${n.name}: ${r.err}`); continue; }
      // файл копируем, чтобы удаление картинки у одного номинанта не сносило её у другого
      let file = r.file;
      if (r.used) { file = crypto.randomBytes(12).toString("hex") + ".png"; fs.copyFileSync(path.join(UPLOADS, r.file), path.join(UPLOADS, file)); }
      r.used = true; setSkin(n, file, r.name); done.push(n.name);
    } catch (e) { miss.push(`${n.name}: ${e.message}`); }
  }
  res.json({ ok: true, done, miss });
});
admin.delete("/nominee/:id/image", (req, res) => {
  const n = q("SELECT * FROM nominees WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такого" });
  q("UPDATE nominees SET img='', img_type='' WHERE id=?").run(n.id);
  removeFile(n.img);
  res.json({ ok: true });
});
admin.post("/default-figure", (req, res) => {
  try {
    const { file, type } = saveImage(req.body.data);
    removeFile(getSetting("default_img", ""));
    setSetting("default_img", file); setSetting("default_img_type", type);
    res.json({ ok: true, type });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Номинации и группы
admin.post("/nomination", (req, res) => {
  const gid = int(req.body.groupId), title = str(req.body.title, 64);
  if (!title || !q("SELECT id FROM groups_ WHERE id=?").get(gid)) return res.status(400).json({ error: "Нужны группа и название" });
  const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM nominations WHERE group_id=?").get(gid).s;
  q("INSERT INTO nominations(group_id,title,icon,descr,sort) VALUES(?,?,?,?,?)").run(gid, title, str(req.body.icon, 20) || "crown", str(req.body.descr, 200), sort);
  res.json({ ok: true });
});
// своя картинка-иконка номинации (награда)
admin.post("/nomination/:id/icon", (req, res) => {
  const n = q("SELECT * FROM nominations WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такой" });
  try {
    const { file } = saveImage(req.body.data);
    if (n.icon && n.icon.startsWith("/uploads/")) removeFile(n.icon.slice(9));
    q("UPDATE nominations SET icon=? WHERE id=?").run("/uploads/" + file, n.id);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
admin.patch("/nomination/:id", (req, res) => {
  const n = q("SELECT * FROM nominations WHERE id=?").get(int(req.params.id));
  if (!n) return res.status(404).json({ error: "Нет такой" });
  const b = req.body;
  const gid = b.groupId != null && q("SELECT id FROM groups_ WHERE id=?").get(int(b.groupId)) ? int(b.groupId) : n.group_id;
  q("UPDATE nominations SET title=?, icon=?, descr=?, group_id=? WHERE id=?").run(
    b.title != null ? (str(b.title, 64) || n.title) : n.title,
    b.icon != null ? str(b.icon, 200) : n.icon,
    b.descr != null ? str(b.descr, 200) : n.descr, gid, n.id);
  res.json({ ok: true });
});
admin.delete("/nomination/:id", (req, res) => {
  const id = int(req.params.id);
  q("SELECT img FROM nominees WHERE nomination_id=?").all(id).forEach(r => removeFile(r.img));
  q("DELETE FROM nominations WHERE id=?").run(id);
  res.json({ ok: true });
});
admin.patch("/group/:id", (req, res) => {
  const g = q("SELECT * FROM groups_ WHERE id=?").get(int(req.params.id));
  if (!g) return res.status(404).json({ error: "Нет такой" });
  const cols = Math.min(4, Math.max(1, int(req.body.cols) || g.cols));
  const layout = req.body.layout === "carousel" ? "carousel" : (req.body.layout === "grid" ? "grid" : g.layout);
  q("UPDATE groups_ SET title=?, cols=?, layout=? WHERE id=?").run(str(req.body.title, 64) || g.title, cols, layout, g.id);
  res.json({ ok: true });
});
admin.post("/group", (req, res) => {
  const title = str(req.body.title, 64);
  if (!title) return res.status(400).json({ error: "Нужно название" });
  const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM groups_").get().s;
  q("INSERT INTO groups_(title,cols,sort) VALUES(?,?,?)").run(title, 3, sort);
  res.json({ ok: true });
});
admin.delete("/group/:id", (req, res) => {
  const id = int(req.params.id);
  if (q("SELECT COUNT(*) c FROM nominations WHERE group_id=?").get(id).c) return res.status(400).json({ error: "Сначала удали или перенеси номинации из группы" });
  q("DELETE FROM groups_ WHERE id=?").run(id);
  res.json({ ok: true });
});

// Предложенные номинанты
// Можно сразу с картинкой: img — файл (data:...), skin:true — скачать скин по нику из заявки
admin.post("/suggestion/:id/approve", async (req, res) => {
  const s = q("SELECT * FROM suggestions WHERE id=?").get(int(req.params.id));
  if (!s || !s.nomination_id) return res.status(404).json({ error: "Нет такой заявки" });
  if (s.status === "approved") return res.status(400).json({ error: "Эта заявка уже добавлена" });
  let img = null, warn = "";
  try {
    if (req.body.img) img = saveImage(req.body.img);
    else if (req.body.skin) { const r = await fetchSkin(str(req.body.nick, 16) || s.mc || s.name); img = { file: r.file, type: "skin", mcName: r.name }; }
  } catch (e) { if (req.body.img) return res.status(400).json({ error: e.message }); warn = e.message; }
  let id = 0;
  tx(() => {
    const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM nominees WHERE nomination_id=?").get(s.nomination_id).s;
    id = Number(q("INSERT INTO nominees(nomination_id,name,mc,yt,sort,img,img_type) VALUES(?,?,?,?,?,?,?)")
      .run(s.nomination_id, s.name, s.mc || (img && img.mcName) || "", s.yt, sort, img ? img.file : "", img ? img.type : "").lastInsertRowid);
    q("UPDATE suggestions SET status='approved' WHERE id=?").run(s.id);
  });
  res.json({ ok: true, id, warn });
});
// Бан автора: аккаунт больше не голосует и не шлёт заявки, все его новые заявки удаляются.
// ip:true — ещё и закрыть заявки с его адреса (против одного человека с кучей аккаунтов)
admin.post("/suggestion/:id/ban", (req, res) => {
  const s = q("SELECT * FROM suggestions WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такой заявки" });
  const me = req.user ? req.user.id : 0;
  if (s.user_id && s.user_id === me) return res.status(400).json({ error: "Себя заблокировать нельзя" });
  const u = s.user_id ? q("SELECT admin FROM users WHERE id=?").get(s.user_id) : null;
  if (u && u.admin) return res.status(400).json({ error: "Это админ — его не блокируем" });
  let removed = 0;
  tx(() => {
    if (s.user_id) {
      q("UPDATE users SET banned=1 WHERE id=?").run(s.user_id);
      q("DELETE FROM sessions WHERE user_id=? AND admin=0").run(s.user_id);
      removed += Number(q("DELETE FROM suggestions WHERE user_id=? AND status='new'").run(s.user_id).changes);
    }
    if (req.body.ip && s.ip) {
      q("INSERT OR IGNORE INTO suggest_bans(ip,at,note) VALUES(?,?,?)").run(s.ip, now(), String(s.mc || s.name).slice(0, 32));
      removed += Number(q("DELETE FROM suggestions WHERE ip=? AND status='new'").run(s.ip).changes);
    }
    if (s.status === "new") q("DELETE FROM suggestions WHERE id=?").run(s.id);
  });
  res.json({ ok: true, removed });
});
// Убрать повторы: одинаковый ник в одной номинации — оставляем самую раннюю заявку;
// заявки на тех, кто уже есть в этой номинации, — тоже убираем
admin.post("/suggestions/dedupe", (req, res) => {
  const key = (x) => String(x.mc || x.name || "").trim().toLowerCase();
  const have = {};
  q("SELECT nomination_id, name, mc FROM nominees").all().forEach(n => { have[n.nomination_id + "|" + String(n.mc || "").trim().toLowerCase()] = 1; have[n.nomination_id + "|" + String(n.name || "").trim().toLowerCase()] = 1; });
  const seen = {}, del = [];
  q("SELECT id, nomination_id, name, mc FROM suggestions WHERE status='new' ORDER BY created_at, id").all().forEach(x => {
    const k = x.nomination_id + "|" + key(x);
    if (have[k] || seen[k]) del.push(x.id); else seen[k] = 1;
  });
  tx(() => del.forEach(id => q("DELETE FROM suggestions WHERE id=?").run(id)));
  res.json({ ok: true, removed: del.length });
});
admin.delete("/suggest-bans", (req, res) => { const n = q("DELETE FROM suggest_bans").run().changes; res.json({ ok: true, removed: Number(n) }); });
admin.post("/suggestion/:id/reject", (req, res) => {
  q("UPDATE suggestions SET status='rejected' WHERE id=?").run(int(req.params.id));
  res.json({ ok: true });
});
admin.delete("/suggestion/:id", (req, res) => {
  q("DELETE FROM suggestions WHERE id=?").run(int(req.params.id));
  res.json({ ok: true });
});

// Спонсоры
function tgName(v) { v = str(v, 64).replace(/^https?:\/\/t\.me\//i, "").replace(/^@?/, ""); return v ? "@" + v.replace(/[^A-Za-z0-9_]/g, "") : ""; }
admin.post("/sponsor", (req, res) => {
  const b = req.body, name = str(b.name, 40);
  if (!name) return res.status(400).json({ error: "Нужно название" });
  if (!req.isOwner && /kadro|кадро/i.test(name + " " + (b.url || ""))) return res.status(403).json({ error: "Спонсора Kadro может добавить только владелец сайта" });
  const sort = q("SELECT COALESCE(MAX(sort),0)+1 s FROM sponsors").get().s;
  q("INSERT INTO sponsors(name,descr,url,tg,check_sub,sort) VALUES(?,?,?,?,?,?)").run(name, str(b.descr, 200), safeUrl(b.url), tgName(b.tg), b.check ? 1 : 0, sort);
  res.json({ ok: true });
});
// Kadro закреплён разработчиком сайта: из админки не меняется и не удаляется
admin.use("/sponsor/:id", (req, res, next) => int(req.params.id) === kadroId() && !req.isOwner ? res.status(403).json({ error: "Kadro закреплён разработчиком сайта — его нельзя менять или удалять" }) : next());
admin.patch("/sponsor/:id", (req, res) => {
  const s = q("SELECT * FROM sponsors WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такого" });
  const b = req.body;
  q("UPDATE sponsors SET name=?, descr=?, url=?, tg=?, check_sub=? WHERE id=?").run(
    str(b.name, 40) || s.name, b.descr != null ? str(b.descr, 200) : s.descr,
    b.url != null ? safeUrl(b.url) : s.url, b.tg != null ? tgName(b.tg) : s.tg,
    b.check != null ? (b.check ? 1 : 0) : s.check_sub, s.id);
  subCache.clear();
  res.json({ ok: true });
});
admin.post("/sponsor/:id/image", (req, res) => {
  const s = q("SELECT * FROM sponsors WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такого" });
  try {
    const { file } = saveImage(req.body.data);
    q("UPDATE sponsors SET img=? WHERE id=?").run(file, s.id);
    removeFile(s.img);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
// баннер в шапке сайта (широкая картинка); у кого он есть — тот наверху, а не в нижних полосках
admin.post("/sponsor/:id/banner", (req, res) => {
  const s = q("SELECT * FROM sponsors WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такого" });
  try {
    const { file } = saveImage(req.body.data);
    q("UPDATE sponsors SET banner=? WHERE id=?").run(file, s.id);
    removeFile(s.banner);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
admin.delete("/sponsor/:id/banner", (req, res) => {
  const s = q("SELECT * FROM sponsors WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такого" });
  q("UPDATE sponsors SET banner='' WHERE id=?").run(s.id); removeFile(s.banner);
  res.json({ ok: true });
});
admin.delete("/sponsor/:id/image", (req, res) => {
  const s = q("SELECT * FROM sponsors WHERE id=?").get(int(req.params.id));
  if (!s) return res.status(404).json({ error: "Нет такого" });
  q("UPDATE sponsors SET img='' WHERE id=?").run(s.id); removeFile(s.img);
  res.json({ ok: true });
});
admin.delete("/sponsor/:id", (req, res) => {
  q("DELETE FROM sponsors WHERE id=?").run(int(req.params.id));
  res.json({ ok: true });
});

// Проверка: может ли бот смотреть подписчиков каждого канала
admin.get("/checkbot", async (req, res) => {
  if (!BOT_TOKEN) return res.json({ ok: false, error: "BOT_TOKEN не задан — подписки не проверяются" });
  try {
    const me = await tg("getMe", {});
    if (!me.ok) return res.json({ ok: false, error: "Токен бота неверный" });
    const list = q("SELECT * FROM sponsors WHERE tg<>''").all();
    const channels = await Promise.all(list.map(async s => {
      const r = await tg("getChatMember", { chat_id: s.tg, user_id: me.result.id });
      return { name: s.name, tg: s.tg, ok: r.ok && r.result.status === "administrator", status: r.ok ? r.result.status : r.description };
    }));
    res.json({ ok: true, bot: "@" + me.result.username, channels });
  } catch (e) { res.json({ ok: false, error: "Нет связи с Telegram: " + e.message }); }
});

admin.post("/settings", (req, res) => {
  if (req.body.votingOpen != null) setSetting("voting_open", req.body.votingOpen ? "1" : "0");
  if (req.body.requireTg != null) setSetting("require_tg", req.body.requireTg ? "1" : "0");
  res.json({ ok: true });
});

// Выгрузка голосов в CSV (открывается в Excel)
// Проверка голосов: адреса, с которых голосовало несколько аккаунтов
admin.get("/fraud", (req, res) => {
  const min = Math.max(2, int(req.query.min) || 3), stage = stageNow();
  const groups = q(`SELECT ip_hash, COUNT(DISTINCT user_id) accounts, COUNT(*) votes FROM votes
    WHERE ip_hash<>'' AND stage=? GROUP BY ip_hash HAVING accounts>=? ORDER BY accounts DESC LIMIT 50`).all(stage, min);
  const users = q(`SELECT u.id, u.name, u.email, u.via, u.banned, u.created_at, COUNT(v.nomination_id) votes FROM votes v JOIN users u ON u.id=v.user_id
    WHERE v.ip_hash=? AND v.stage=? GROUP BY u.id ORDER BY u.created_at`);
  res.json({
    min, stage, banned: q("SELECT COUNT(*) c FROM users WHERE banned=1").get().c,
    groups: groups.map(g => ({ ...g, users: users.all(g.ip_hash, stage) })),
    recent: q(`SELECT COUNT(*) c FROM users WHERE created_at>?`).get(now() - 3600e3).c
  });
});
// Заблокировать аккаунт: его голоса перестают считаться (не удаляются — можно вернуть)
admin.post("/user/:id/ban", (req, res) => {
  const id = int(req.params.id);
  if (req.user && req.user.id === id) return res.status(400).json({ error: "Себя заблокировать нельзя" });
  q("UPDATE users SET banned=? WHERE id=?").run(req.body.banned ? 1 : 0, id);
  if (req.body.banned) q("DELETE FROM sessions WHERE user_id=? AND admin=0").run(id);
  res.json({ ok: true });
});
admin.post("/user/ban-many", (req, res) => {
  const ids = (Array.isArray(req.body.ids) ? req.body.ids : []).map(int).filter(Boolean).slice(0, 500);
  const me = req.user ? req.user.id : 0;
  tx(() => ids.filter(i => i !== me).forEach(i => { q("UPDATE users SET banned=1 WHERE id=?").run(i); q("DELETE FROM sessions WHERE user_id=? AND admin=0").run(i); }));
  res.json({ ok: true });
});
// Резервные копии
admin.get("/backups", (req, res) => {
  fs.mkdirSync(BACKUPS, { recursive: true });
  res.json(fs.readdirSync(BACKUPS).filter(f => f.endsWith(".db")).sort().reverse()
    .map(f => ({ name: f, size: fs.statSync(path.join(BACKUPS, f)).size })));
});
admin.post("/backup", (req, res) => {
  try { res.json({ ok: true, name: backupDb("ruchnoy-" + Date.now().toString(36)) }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});
admin.get("/backup/:name", (req, res) => {
  const name = path.basename(String(req.params.name));
  if (!/^mineslay-[\w-]+\.db$/.test(name) || !fs.existsSync(path.join(BACKUPS, name))) return res.status(404).json({ error: "Нет такой копии" });
  res.download(path.join(BACKUPS, name));
});

admin.get("/export.csv", (req, res) => {
  const stage = stageNow(), t = tally(stage);
  const rows = q(`SELECT g.title grp, n.title nomination, x.id, x.name nominee, x.finalist FROM nominees x
    JOIN nominations n ON n.id=x.nomination_id JOIN groups_ g ON g.id=n.group_id ORDER BY g.sort, n.sort, x.sort`).all();
  const esc = v => `"${String(v).replace(/"/g, '""')}"`;
  const csv = "\uFEFFЭтап;Группа;Номинация;Номинант;Финалист;Голоса зрителей;Голоса жюри;Итог %\n" + rows.map(r => {
    const x = t[r.id] || { aud: 0, jury: 0, score: 0 };
    return [stage, r.grp, r.nomination, r.nominee, r.finalist ? "да" : "", x.aud, x.jury, (x.score * 100).toFixed(1).replace(".", ",")].map(esc).join(";");
  }).join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=mineslay-votes.csv");
  res.send(csv);
});

app.use("/api/admin", admin);
app.use("/api", (req, res) => res.status(404).json({ error: "Нет такого адреса" }));

// ---------- Статика ----------
// Тяжёлые файлы (видео снега, музыка, звуки) можно отдавать с GitHub Pages, чтобы не грузить домашний интернет
const ASSETS_URL = (process.env.ASSETS_URL || "").replace(/\/$/, "");
if (/^https:\/\//.test(ASSETS_URL)) app.get(/^\/(video|audio)\/[\w.-]+$/, (req, res) => res.redirect(302, ASSETS_URL + req.path));
app.use("/uploads", express.static(UPLOADS, { maxAge: "30d", immutable: true }));
// Код админки (admin.html, admin.js) видит только вошедший админ; остальным — отдельная форма входа без кода админки
app.get(["/admin", "/admin/"], (req, res) => { res.setHeader("Cache-Control", "no-store"); res.sendFile(req.isAdmin ? path.join(__dirname, "public", "admin.html") : path.join(__dirname, "admin-login.html")); });
app.get(["/admin.js", "/admin.html"], (req, res, next) => { if (!req.isAdmin) return res.status(404).type("text").send("Not found"); res.setHeader("Cache-Control", "no-store"); next(); });
app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.type === "entity.too.large" ? "Слишком большой файл" : "Ошибка сервера" });
});

app.listen(PORT, () => {
  console.log(`MineSlay запущен: http://localhost:${PORT}  (админка: /admin)`);
  if (!BOT_TOKEN) console.log("! BOT_TOKEN не задан: вход через Telegram и проверка подписок выключены.");
  if (DEV_LOGIN) console.log("! DEV_LOGIN=1: вход по любому нику. На боевом сервере выключи!");
  if (!ADMIN_PASSWORD) console.log("! ADMIN_PASSWORD не задан: вход в админку по паролю выключен.");
  console.log(`Вход: Telegram ${BOT_TOKEN && BOT_USERNAME ? "вкл" : "выкл"} · VK ${oauthOn("vk") ? "вкл" : "выкл"} · Яндекс ${oauthOn("yandex") ? "вкл" : "выкл"} · Google ${oauthOn("google") ? "вкл" : "выкл"} · Twitch ${oauthOn("twitch") ? "вкл" : "выкл"} · почта ${SMTP.host ? "вкл" : (DEV_LOGIN ? "DEV (код в консоли)" : "выкл")} · капча ${CAPTCHA_ON ? CAPTCHA.provider : "выкл"}`);
});
