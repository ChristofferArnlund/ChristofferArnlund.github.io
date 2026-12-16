// Christoffer Arnlund: the hero drawing.
// One line on a walk: a dachshund, a dove with an olive sprig, and Leo over its real stars.
// Drawn with a broad nib in sand: grainy ink, thick and thin by stroke direction, loose grains
// that drift in and settle as the pen passes. Geometry is precomputed in hero-art-data.js
// (built by site-src/art/). Reduced motion gets the finished drawing at once.
(function () {
  'use strict';
  const cv = document.querySelector('.art'), A = window.HERO_ART;
  if (!cv || !A || !cv.getContext) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CROP = { x: 560, y: 28, w: 880, h: 860 };          // the drawing's bounds in its 1440 x 900 frame
  const COL = { moon: [245, 238, 255], peach: [255, 179, 138], sky: [124, 200, 255], lime: [198, 243, 107] };
  const GLOW = { moon: 'rgba(201,167,255,.55)', peach: 'rgba(255,179,138,.6)', sky: 'rgba(124,200,255,.6)', lime: 'rgba(198,243,107,.6)' };
  const FADE = 380;
  const eo = t => 1 - Math.pow(1 - t, 3);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * rnd()); };

  // Edges of every stroke, in drawing units.
  const S = A.strokes.map(s => {
    const P = s.pts, n = P.length, o = { n, pts: P, t0: s.t0, speed: s.speed, col: s.col, grain: s.grain, done: 0 };
    ['Lx', 'Ly', 'Rx', 'Ry', 'Nx', 'Ny'].forEach(k => (o[k] = new Float32Array(n)));
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      o.Nx[i] = -ty; o.Ny[i] = tx; const h = P[i][2] / 2;
      o.Lx[i] = P[i][0] - ty * h; o.Ly[i] = P[i][1] + tx * h; o.Rx[i] = P[i][0] + ty * h; o.Ry[i] = P[i][1] - tx * h;
    }
    return o;
  });

  let ctx, ink, glow, inkC, glowC, pat, k = 1, m = [1, 0, 0, 1, 0, 0];
  let fresh = [], grains = [], t0 = null, raf = 0, finished = false, visible = true, pausedAt = 0;

  function setup() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    const s = Math.min(w / CROP.w, h / CROP.h);
    const absolute = getComputedStyle(cv).position === 'absolute';
    const ox = (absolute ? w - CROP.w * s : (w - CROP.w * s) / 2) - CROP.x * s, oy = (h - CROP.h * s) / 2 - CROP.y * s;
    k = dpr * s; m = [k, 0, 0, k, dpr * ox, dpr * oy];
    const mk = () => { const c = document.createElement('canvas'); c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d'); x.setTransform(...m); return [c, x]; };
    cv.width = w * dpr; cv.height = h * dpr; ctx = cv.getContext('2d'); ctx.setTransform(...m);
    [inkC, ink] = mk(); [glowC, glow] = mk();
    pat = {};
    for (const key in COL) {                                 // sand: speckled alpha, one device pixel per grain
      const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
      const x = c.getContext('2d'), im = x.createImageData(N, N), [cr, cg, cb] = COL[key];
      for (let i = 0; i < N * N; i++) {
        const u = i % N, v = (i / N) | 0, clump = 0.5 + 0.5 * Math.sin(u * 0.21 + v * 0.17) * Math.sin(u * 0.05 - v * 0.09);
        const a = rnd() < 0.12 + 0.1 * clump ? 0.08 + 0.3 * rnd() : 0.62 + 0.38 * rnd();
        im.data.set([cr, cg, cb, 255 * a], 4 * i);
      }
      x.putImageData(im, 0, 0);
      const p = ctx.createPattern(c, 'repeat'); if (p.setTransform) p.setTransform(new DOMMatrix().scale(1 / k)); pat[key] = p;
    }
  }
  function quads(x, s, a, b) {
    x.beginPath();
    for (let i = a; i < b && i < s.n - 1; i++) {
      x.moveTo(s.Lx[i], s.Ly[i]); x.lineTo(s.Lx[i + 1], s.Ly[i + 1]); x.lineTo(s.Rx[i + 1], s.Ry[i + 1]); x.lineTo(s.Rx[i], s.Ry[i]); x.closePath();
    }
  }
  function bake(s, a, b) {
    quads(ink, s, a, b); ink.fillStyle = pat[s.col]; ink.fill();
    quads(glow, s, a, b); glow.shadowColor = GLOW[s.col]; glow.shadowBlur = 9 * k; glow.fillStyle = GLOW[s.col]; glow.fill(); glow.shadowBlur = 0;
  }
  function spawn(s, a, b, now) {
    for (let i = a; i < b && i < s.n; i++) {
      const w = s.pts[i][2], n = Math.round(s.grain * (0.3 + w * 0.4) * (0.6 + rnd() * 0.8));
      for (let j = 0; j < n; j++) {
        const stray = rnd() < 0.035, off = gauss() * (stray ? 2.4 + 0.6 * w : 0.3 * w + 0.22);
        const tx = s.pts[i][0] + s.Nx[i] * off + (rnd() - 0.5) * 0.8, ty = s.pts[i][1] + s.Ny[i] * off + (rnd() - 0.5) * 0.8;
        const ang = rnd() * 6.2832, d = 5 + rnd() * rnd() * 34;
        grains.push({ x0: tx + Math.cos(ang) * d, y0: ty + Math.sin(ang) * d - 4 * rnd(), tx, ty, t: now + rnd() * 160,
          dur: 520 + rnd() * 700, sz: 0.45 + rnd() * (stray ? 0.6 : 0.9), al: stray ? 0.18 + 0.3 * rnd() : 0.35 + 0.55 * rnd(), col: COL[s.col] });
      }
    }
  }
  function settle(now) {
    for (let i = fresh.length - 1; i >= 0; i--) if (now - fresh[i].t >= FADE) { const f = fresh[i]; bake(f.s, f.a, f.b); fresh.splice(i, 1); }
    let j = 0;
    for (const g of grains) {
      if (now - g.t >= g.dur) { ink.fillStyle = `rgba(${g.col[0]},${g.col[1]},${g.col[2]},${g.al})`; ink.fillRect(g.tx, g.ty, g.sz, g.sz); }
      else grains[j++] = g;
    }
    grains.length = j;
  }
  function render(now, tip, breathe) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 0.5 + 0.12 * Math.sin(now / 1700) * breathe; ctx.drawImage(glowC, 0, 0);
    ctx.globalAlpha = 1; ctx.drawImage(inkC, 0, 0); ctx.setTransform(...m);
    for (const f of fresh) { ctx.globalAlpha = Math.min(1, (now - f.t) / FADE) ** 1.4; quads(ctx, f.s, f.a, f.b); ctx.fillStyle = pat[f.s.col]; ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const g of grains) {
      const q = Math.min(1, Math.max(0, (now - g.t) / g.dur)); if (!q) continue; const e = eo(q);
      ctx.fillStyle = `rgba(${g.col[0]},${g.col[1]},${g.col[2]},${g.al * Math.min(1, q * 2.2)})`;
      ctx.fillRect(g.x0 + (g.tx - g.x0) * e, g.y0 + (g.ty - g.y0) * e, g.sz, g.sz);
    }
    if (tip) dot(tip[0], tip[1], 26, [226, 210, 255], 0.3);
    for (const d of A.dots) {
      const q = Math.min(1, Math.max(0, (now - d.t) / 600)); if (!q) continue;
      const tw = d.tw ? 0.82 + 0.18 * Math.sin(now / 900 + d.x) * breathe : 1, c = COL[d.col];
      if (d.glow) dot(d.x, d.y, d.glow, c, 0.42 * q * tw);
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${q})`; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * (0.6 + 0.4 * eo(q)), 0, 6.2832); ctx.fill();
    }
  }
  function dot(x, y, r, c, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${a})`); g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function finish() {                                        // the whole drawing, settled
    fresh = []; grains = [];
    for (const s of S) { bake(s, 0, s.n); spawn(s, 0, s.n, -1e9); s.done = s.n; }
    settle(1e9); finished = true;
  }
  function frame(ts) {
    raf = 0;
    if (t0 === null) t0 = ts;
    const now = ts - t0; let tip = null;
    if (!finished) {
      for (const s of S) {
        if (now < s.t0 || s.done >= s.n) continue;
        const upto = Math.min(s.n, Math.floor((now - s.t0) * s.speed));
        if (upto > s.done) {
          fresh.push({ s, a: Math.max(0, s.done - 1), b: upto, t: now }); spawn(s, s.done, upto, now); s.done = upto;
          if (s === S[0] && upto < s.n) tip = s.pts[upto - 1];
        }
      }
      settle(now);
      if (now > A.end + 1600 && !fresh.length && !grains.length) { finished = true; cv.dataset.done = '1'; }
    }
    render(now, tip, finished ? 1 : 0);
    if (reduce && finished) return;
    if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    else pausedAt = performance.now();
  }
  function resume() {
    if (raf || (reduce && finished)) return;
    if (pausedAt && t0 !== null) t0 += performance.now() - pausedAt;
    pausedAt = 0; raf = requestAnimationFrame(frame);
  }

  setup();
  if (reduce) { finish(); cv.dataset.done = '1'; render(0, null, 0); return; }
  raf = requestAnimationFrame(frame);

  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) resume(); }).observe(cv);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  let size = cv.getBoundingClientRect().width + 'x' + cv.getBoundingClientRect().height, timer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const r = cv.getBoundingClientRect(), now = r.width + 'x' + r.height;
      if (now === size) return; size = now;
      setup(); for (const s of S) s.done = 0; finish(); cv.dataset.done = '1';
      if (!raf) render(0, null, 1);
    }, 150);
  });
})();
