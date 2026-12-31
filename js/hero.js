/* Swaps the two home images through soft clouds that never stop drifting.
   Timing, in milliseconds: */
var CROSS = 11000; // how long one cloud front takes to cross
var EVERY = 7000;  // a new front starts this often; keep it shorter than CROSS
var SOFT = 0.13;   // edge softness: lower is crisper, higher is mistier

(function () {
  var stage = document.querySelector('.stage');
  var imgs = Array.prototype.slice.call(stage.querySelectorAll('img'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  function make() { var c = document.createElement('canvas'); return { c: c, x: c.getContext('2d') }; }
  var view = make(), layer = make(), mask = make();
  view.c.setAttribute('aria-hidden', 'true');
  var W, H, mw, mh, data, base = 0, next = 1, waves = [], clock = 0, due = 0, last = null;

  // Each puff is a circle that starts at its own moment and keeps growing.
  // The returned field stores when the cloud reaches each point, from 0 to 1.
  function buildCloud() {
    var field = new Float32Array(mw * mh), ratio = W / H, puffs = [], n = Math.round(16 + 14 * ratio), i, x, y;
    for (i = 0; i < n; i++) {
      var px = (i + Math.random()) / n * (ratio + 0.3) - 0.15;
      puffs.push([px, Math.random() * 1.2 - 0.1, px / ratio * 1.5 + Math.random() * 0.45, 0.75 + Math.random() * 0.7]);
    }
    var lo = Infinity, hi = -Infinity, k = 14;
    for (y = 0; y < mh; y++) for (x = 0; x < mw; x++) {
      var u = x / mw * ratio, v = y / mh, sum = 0;
      for (i = 0; i < n; i++) {
        var p = puffs[i], dx = u - p[0], dy = v - p[1];
        sum += Math.exp(-k * (p[2] + Math.sqrt(dx * dx + dy * dy) * 1.9 / p[3]));
      }
      var f = -Math.log(sum + 1e-30) / k;
      field[y * mw + x] = f;
      if (f < lo) lo = f;
      if (f > hi) hi = f;
    }
    for (i = 0; i < field.length; i++) field[i] = (field[i] - lo) / (hi - lo);
    return field;
  }

  function resize() {
    var r = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    [view, layer].forEach(function (o) { o.c.width = W * r; o.c.height = H * r; o.x.setTransform(r, 0, 0, r, 0, 0); });
    mw = 200; mh = Math.max(40, Math.round(200 * H / W));
    if (mh > 260) { mh = 260; mw = Math.round(260 * W / H); }
    mask.c.width = mw; mask.c.height = mh;
    data = mask.x.createImageData(mw, mh);
    waves.forEach(function (w) { w.field = buildCloud(); });
    draw();
  }

  function paint(ctx, img) {
    var s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    var w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.drawImage(img, (W - w) * 0.5, (H - h) * 0.62, w, h);
  }

  function draw() {
    paint(view.x, imgs[base]);
    waves.forEach(function (w) {
      var edge = (clock - w.born) / CROSS * (1 + SOFT), i, a;
      for (i = 0; i < w.field.length; i++) {
        a = Math.max(0, Math.min(1, (edge - w.field[i]) / SOFT));
        data.data[i * 4 + 3] = a * a * (3 - 2 * a) * 255;
      }
      mask.x.putImageData(data, 0, 0);
      layer.x.globalCompositeOperation = 'copy';
      paint(layer.x, imgs[w.img]);
      layer.x.globalCompositeOperation = 'destination-in';
      layer.x.imageSmoothingQuality = 'high';
      layer.x.drawImage(mask.c, 0, 0, W, H);
      view.x.drawImage(layer.c, 0, 0, W, H);
    });
  }

  function frame(now) {
    // Capped step, so returning to a background tab never causes a jump
    clock += last === null ? 0 : Math.min(now - last, 50);
    last = now;
    if (clock >= due) {
      waves.push({ born: clock, img: next, field: buildCloud() });
      next = 1 - next;
      due = clock + EVERY;
    }
    while (waves.length && clock - waves[0].born >= CROSS) base = waves.shift().img;
    draw();
    requestAnimationFrame(frame);
  }

  Promise.all(imgs.map(function (i) { return i.decode(); })).then(function () {
    stage.appendChild(view.c);
    resize();
    addEventListener('resize', resize);
    requestAnimationFrame(frame);
  }).catch(function () { /* the still image stays in place */ });
})();
