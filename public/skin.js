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
  // камера: поворот 28° и взгляд чуть сверху (16°)
  var TH = 34 * Math.PI / 180, PH = 18 * Math.PI / 180, CT = Math.cos(TH), ST = Math.sin(TH), CP = Math.cos(PH), SP = Math.sin(PH);
  function proj(x, y, z) { var x1 = x * CT - z * ST, z1 = x * ST + z * CT; return [x1, y * CP + z1 * SP, z1 * CP - y * SP]; }
  var D2R = Math.PI / 180;
  // поза: шаг (руки и ноги вразнос), голова чуть повёрнута — как у готовых рендеров
  var POSE = {
    head: { rx: -5, ry: -10 },
    rArm: { rx: 24, rz: 4 }, lArm: { rx: -24, rz: -4 },
    rLeg: { rx: -20 }, lLeg: { rx: 20 }
  };
  // поворот точки вокруг опорной точки piv: сначала вокруг X (вперёд-назад), потом Z (вбок), потом Y (голова)
  function rot(p, piv, r) {
    var x = p[0] - piv[0], y = p[1] - piv[1], z = p[2] - piv[2], c, s, t;
    if (r.rx) { c = Math.cos(r.rx * D2R); s = Math.sin(r.rx * D2R); t = y * c - z * s; z = y * s + z * c; y = t; }
    if (r.rz) { c = Math.cos(r.rz * D2R); s = Math.sin(r.rz * D2R); t = x * c - y * s; y = x * s + y * c; x = t; }
    if (r.ry) { c = Math.cos(r.ry * D2R); s = Math.sin(r.ry * D2R); t = x * c + z * s; z = -x * s + z * c; x = t; }
    return [x + piv[0], y + piv[1], z + piv[2]];
  }
  function dirRot(v, r) { return rot(v, [0, 0, 0], r); }
  var LIGHT = (function () { var l = [-0.3, -0.85, 0.55], n = Math.hypot(l[0], l[1], l[2]); return [l[0] / n, l[1] / n, l[2] / n]; })();
  // коробка x0..x0+w, y0..y0+h (y вниз), z0..z0+d (z к зрителю); uv — развёртка скина; все 6 граней, невидимые отбрасываются
  function box(sk, x0, y0, z0, w, h, d, u, v, inf, piv, r, out) {
    var e = inf || 0; x0 -= e; y0 -= e; z0 -= e;
    var W = w + 2 * e, Hh = h + 2 * e, D = d + 2 * e, sx = W / w, sy = Hh / h, sz = D / d;
    var xr = x0 + W, yb = y0 + Hh, zf = z0 + D;
    function face(tu, tv, tw, th, P, U, V) {
      // нормаль = U×V (наружу), после позы
      var n = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
      var nl = Math.hypot(n[0], n[1], n[2]); n = dirRot([n[0] / nl, n[1] / nl, n[2] / nl], r);
      var nz1 = n[0] * ST + n[2] * CT;
      if (nz1 * CP - n[1] * SP <= 0.001) return; // грань смотрит от камеры
      var lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2], shade = 0.58 + 0.42 * Math.max(0, lit);
      for (var j = 0; j < th; j++) for (var i = 0; i < tw; i++) {
        var k = ((tv + j) * 64 + tu + i) * 4, a = sk.d[k + 3];
        if (!a) continue;
        var o = [P[0] + U[0] * i + V[0] * j, P[1] + U[1] * i + V[1] * j, P[2] + U[2] * i + V[2] * j];
        var pts = [o, [o[0] + U[0], o[1] + U[1], o[2] + U[2]], [o[0] + U[0] + V[0], o[1] + U[1] + V[1], o[2] + U[2] + V[2]], [o[0] + V[0], o[1] + V[1], o[2] + V[2]]];
        var q = pts.map(function (pt) { var t = rot(pt, piv, r); return proj(t[0], t[1], t[2]); });
        out.push({ c: "rgba(" + Math.round(sk.d[k] * shade) + "," + Math.round(sk.d[k + 1] * shade) + "," + Math.round(sk.d[k + 2] * shade) + "," + (a / 255) + ")",
          q: q, z: (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4 + e * 0.01 });
      }
    }
    face(u + d, v, w, d, [x0, y0, z0], [sx, 0, 0], [0, 0, sz]);                 // верх
    face(u + d + w, v, w, d, [x0, yb, zf], [sx, 0, 0], [0, 0, -sz]);            // низ
    face(u + d, v + d, w, h, [x0, y0, zf], [sx, 0, 0], [0, sy, 0]);             // перед
    face(u + 2 * d + w, v + d, w, h, [xr, y0, z0], [-sx, 0, 0], [0, sy, 0]);   // спина
    face(u + d + w, v + d, d, h, [xr, y0, zf], [0, 0, -sz], [0, sy, 0]);        // левый бок персонажа (справа на экране)
    face(u, v + d, d, h, [x0, y0, z0], [0, 0, sz], [0, sy, 0]);                 // правый бок (слева на экране)
  }
  function build3d(sk) {
    var aw = sk.slim ? 3 : 4, q = [], L = sk.legacy;
    // [x0,y0,z0, w,h,d, u,v (основа), u,v (2-й слой), опорная точка, поза]
    var parts = [
      [4 - aw, 8, 2, aw, 12, 4, 40, 16, 40, 32, [4 - aw / 2, 9, 4], POSE.rArm],                       // правая рука (слева на экране)
      [4, 20, 2, 4, 12, 4, 0, 16, 0, 32, [6, 20, 4], POSE.rLeg],                                       // правая нога
      [8, 20, 2, 4, 12, 4, L ? 0 : 16, L ? 16 : 48, 0, 48, [10, 20, 4], POSE.lLeg],                    // левая нога
      [4, 8, 2, 8, 12, 4, 16, 16, 16, 32, [8, 14, 4], {}],                                             // тело
      [12, 8, 2, aw, 12, 4, L ? 40 : 32, L ? 16 : 48, 48, 48, [12 + aw / 2, 9, 4], POSE.lArm],         // левая рука
      [4, 0, 0, 8, 8, 8, 0, 0, 32, 0, [8, 8, 4], POSE.head]                                           // голова
    ];
    parts.forEach(function (p) {
      box(sk, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], 0, p[10], p[11], q);
      if (!L) box(sk, p[0], p[1], p[2], p[3], p[4], p[5], p[8], p[9], p[6] === 0 && p[7] === 0 ? .5 : .25, p[10], p[11], q);
    });
    q.sort(function (a, b) { return a.z - b.z; }); // дальнее → ближнее
    return q;
  }
  function draw3d(canvas, url, scale) {
    canvas.width = 22 * scale; canvas.height = 32 * scale; // шире плоской: руки и ноги в шаге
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
