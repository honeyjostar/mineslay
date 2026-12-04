// Рендер скина Minecraft (вид спереди) в canvas.
// Поддерживает скины 64×64 и старые 64×32, тонкие руки (Alex) и второй слой.
(function () {
  var cache = {};

  function load(url) {
    if (!cache[url]) {
      cache[url] = new Promise(function (ok, fail) {
        var img = new Image();
        img.onload = function () { ok(buildFigure(img)); };
        img.onerror = fail;
        img.src = url;
      });
    }
    return cache[url];
  }

  // Собирает фигурку 16×32 пикселя
  function buildFigure(img) {
    var src = document.createElement("canvas");
    src.width = 64; src.height = 64;
    var s = src.getContext("2d");
    s.drawImage(img, 0, 0);
    var legacy = img.height === 32;
    var slim = !legacy && s.getImageData(54, 20, 1, 1).data[3] === 0;
    var aw = slim ? 3 : 4;

    var fig = document.createElement("canvas");
    fig.width = 16; fig.height = 32;
    var f = fig.getContext("2d");
    f.imageSmoothingEnabled = false;

    function part(sx, sy, w, h, dx, dy, mirror) {
      if (mirror) {
        f.save(); f.translate(dx + w, dy); f.scale(-1, 1);
        f.drawImage(src, sx, sy, w, h, 0, 0, w, h);
        f.restore();
      } else f.drawImage(src, sx, sy, w, h, dx, dy, w, h);
    }
    var rax = 4 - aw; // правая рука (слева на экране)
    // базовый слой
    part(8, 8, 8, 8, 4, 0);                 // голова
    part(20, 20, 8, 12, 4, 8);              // тело
    part(44, 20, aw, 12, rax, 8);           // правая рука
    part(4, 20, 4, 12, 4, 20);              // правая нога
    if (legacy) {
      part(44, 20, aw, 12, 12, 8, true);    // левая рука (зеркало)
      part(4, 20, 4, 12, 8, 20, true);      // левая нога (зеркало)
    } else {
      part(36, 52, aw, 12, 12, 8);
      part(20, 52, 4, 12, 8, 20);
      // второй слой
      part(20, 36, 8, 12, 4, 8);
      part(44, 36, aw, 12, rax, 8);
      part(52, 52, aw, 12, 12, 8);
      part(4, 36, 4, 12, 4, 20);
      part(4, 52, 4, 12, 8, 20);
    }
    part(40, 8, 8, 8, 4, 0);                // шапка/волосы
    return fig;
  }

  // ---------- объёмная фигурка (3/4 сверху), как рендеры у остальных номинантов ----------
  var cache3 = {};
  function pixels(url) {
    if (!cache3[url]) cache3[url] = new Promise(function (ok, fail) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas"); c.width = 64; c.height = 64;
        var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
        ok({ d: x.getImageData(0, 0, 64, 64).data, legacy: img.height === 32, slim: img.height !== 32 && x.getImageData(54, 20, 1, 1).data[3] === 0 });
      };
      img.onerror = fail; img.src = url;
    });
    return cache3[url];
  }
  var TH = 28 * Math.PI / 180, PH = 16 * Math.PI / 180, CT = Math.cos(TH), ST = Math.sin(TH), CP = Math.cos(PH), SP = Math.sin(PH);
  function proj(x, y, z) { var x1 = x * CT - z * ST, z1 = x * ST + z * CT; return [x1, y * CP + z1 * SP]; }
  // коробка: x0..x0+w, y0..y0+h, z0..z0+d (z к зрителю); uv — развёртка скина; видны верх, перед и левый бок персонажа
  function box(t, sk, x0, y0, z0, w, h, d, u, v, inf, out) {
    var e = inf || 0; x0 -= e; y0 -= e; z0 -= e;
    var W = w + 2 * e, Hh = h + 2 * e, D = d + 2 * e, sx = W / w, sy = Hh / h, sz = D / d;
    function face(tu, tv, tw, th, P, U, V, shade) {
      for (var j = 0; j < th; j++) for (var i = 0; i < tw; i++) {
        var k = ((tv + j) * 64 + tu + i) * 4, a = sk.d[k + 3];
        if (!a) continue;
        var o = [P[0] + U[0] * i + V[0] * j, P[1] + U[1] * i + V[1] * j, P[2] + U[2] * i + V[2] * j];
        out.push({ c: "rgba(" + Math.round(sk.d[k] * shade) + "," + Math.round(sk.d[k + 1] * shade) + "," + Math.round(sk.d[k + 2] * shade) + "," + (a / 255) + ")",
          q: [proj(o[0], o[1], o[2]), proj(o[0] + U[0], o[1] + U[1], o[2] + U[2]), proj(o[0] + U[0] + V[0], o[1] + U[1] + V[1], o[2] + U[2] + V[2]), proj(o[0] + V[0], o[1] + V[1], o[2] + V[2])], t: t });
      }
    }
    var zf = z0 + D, xr = x0 + W;
    face(u + d, v, w, d, [x0, y0, z0], [sx, 0, 0], [0, 0, sz], 1);              // верх (низ текстуры — к переду)
    face(u + d, v + d, w, h, [x0, y0, zf], [sx, 0, 0], [0, sy, 0], 0.86);      // перед
    face(u + d + w, v + d, d, h, [xr, y0, zf], [0, 0, -sz], [0, sy, 0], 0.66);  // левый бок персонажа (справа на экране)
  }
  function build3d(sk) {
    var aw = sk.slim ? 3 : 4, q = [], L = sk.legacy;
    // порядок рисования: дальнее → ближнее
    var parts = [
      [0, 4 - aw, 8, 2, aw, 12, 4, 40, 16, 40, 32],          // правая рука (слева на экране)
      [1, 4, 20, 2, 4, 12, 4, 0, 16, 0, 32],                // правая нога
      [2, 8, 20, 2, 4, 12, 4, L ? 0 : 16, L ? 16 : 48, 0, 48], // левая нога
      [3, 4, 8, 2, 8, 12, 4, 16, 16, 16, 32],               // тело
      [4, 12, 8, 2, aw, 12, 4, L ? 40 : 32, L ? 16 : 48, 48, 48], // левая рука
      [5, 4, 0, 0, 8, 8, 8, 0, 0, 32, 0]                    // голова
    ];
    parts.forEach(function (p) {
      box(p[0], sk, p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], 0, q);
      if (!L) box(p[0] + .5, sk, p[1], p[2], p[3], p[4], p[5], p[6], p[9], p[10], p[0] === 5 ? .5 : .25, q);
    });
    return q;
  }
  function draw3d(canvas, url, scale) {
    canvas.width = 16 * scale; canvas.height = 32 * scale;
    return pixels(url).then(function (sk) {
      var q = build3d(sk), mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      q.forEach(function (f) { f.q.forEach(function (p) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); }); });
      var k = Math.min(canvas.width / (mxx - mnx), canvas.height / (mxy - mny)) * 0.98;
      var ox = (canvas.width - (mxx - mnx) * k) / 2 - mnx * k, oy = canvas.height - (mxy - mny) * k - mny * k;
      var c = canvas.getContext("2d"); c.clearRect(0, 0, canvas.width, canvas.height);
      c.lineJoin = "round"; c.lineWidth = Math.max(0.6, k * 0.04);
      q.forEach(function (f) {
        c.beginPath();
        f.q.forEach(function (p, i) { var X = p[0] * k + ox, Y = p[1] * k + oy; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); });
        c.closePath(); c.fillStyle = f.c; c.fill();
        if (f.c.slice(-3) === ",1)") { c.strokeStyle = f.c; c.stroke(); } // закрываем щели между пикселями
      });
    }).catch(function () {});
  }

  // Рисует фигурку в canvas нужного масштаба. mode: "full" — объёмная фигурка, "flat" — плоская спереди, "bust" — голова+торс
  function draw(canvas, url, scale, mode) {
    if (mode === "full") return draw3d(canvas, url, scale);
    var h = mode === "bust" ? 16 : 32;
    canvas.width = 16 * scale; canvas.height = h * scale;
    return load(url).then(function (fig) {
      var c = canvas.getContext("2d");
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(fig, 0, 0, 16, h, 0, 0, 16 * scale, h * scale);
    }).catch(function () {});
  }

  window.Skin = { draw: draw, load: load };
})();
