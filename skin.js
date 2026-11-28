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

  // Рисует фигурку в canvas нужного масштаба. mode: "full" | "bust" (голова+торс)
  function draw(canvas, url, scale, mode) {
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
