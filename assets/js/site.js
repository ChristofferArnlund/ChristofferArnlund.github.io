// Christoffer Arnlund: site behavior.
// 1. The isoline field in the hero: contour lines of a moving Gaussian mixture,
//    the shape of a probability surface. The pointer adds a bump.
// 2. The breakdowns viewer: tabs that load SeeCode diagrams into one frame.
// 3. Small things: frame sizing, the lazy career timeline, the header rule.
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Isoline field ---------- */

  function isolineField(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const hero = canvas.parentElement;

    // Mixture components, in units of the hero's shorter side.
    // bx, by: home position as a share of width and height.
    const bumps = [
      { bx: 0.78, by: 0.34, ax: 0.05, ay: 0.06, fx: 0.031, fy: 0.023, s: 0.24, a: 1.0 },
      { bx: 0.62, by: 0.70, ax: 0.07, ay: 0.04, fx: 0.019, fy: 0.027, s: 0.20, a: 0.8 },
      { bx: 0.93, by: 0.78, ax: 0.04, ay: 0.05, fx: 0.025, fy: 0.017, s: 0.17, a: 0.7 },
      { bx: 0.50, by: 0.22, ax: 0.06, ay: 0.05, fx: 0.015, fy: 0.021, s: 0.28, a: 0.55 },
      { bx: 1.02, by: 0.12, ax: 0.03, ay: 0.04, fx: 0.022, fy: 0.029, s: 0.15, a: 0.6 },
      { bx: 0.30, by: 0.85, ax: 0.05, ay: 0.03, fx: 0.012, fy: 0.018, s: 0.30, a: 0.45 },
    ];
    const LEVELS = [];
    for (let v = 0.1; v < 1.6; v += 0.085) LEVELS.push(v);
    const HIGH = 1.05; // levels above this are drawn in sea glass

    let w = 0, h = 0, dpr = 1, cell = 10, nx = 0, ny = 0, vals = null, unit = 1;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, amp: 0, target: 0 };
    const start = performance.now();
    let running = false, visible = true, raf = 0, last = 0;

    function resize() {
      const r = hero.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      cell = w < 640 ? 12 : 9;
      nx = Math.ceil(w / cell) + 2;
      ny = Math.ceil(h / cell) + 2;
      vals = new Float32Array(nx * ny);
      unit = Math.min(w, h);
    }

    function sample(t, grow) {
      const comps = bumps.map((b) => {
        const cx = (b.bx + b.ax * Math.sin(t * b.fx * 6.283 + b.by * 9)) * w;
        const cy = (b.by + b.ay * Math.cos(t * b.fy * 6.283 + b.bx * 7)) * h;
        const s = b.s * unit;
        return { cx, cy, k: 1 / (2 * s * s), a: b.a * grow };
      });
      if (pointer.amp > 0.002) {
        const s = 0.085 * unit;
        comps.push({ cx: pointer.x, cy: pointer.y, k: 1 / (2 * s * s), a: 0.75 * pointer.amp * grow });
      }
      const n = comps.length;
      let k = 0;
      for (let j = 0; j < ny; j++) {
        const y = j * cell;
        for (let i = 0; i < nx; i++) {
          const x = i * cell;
          let v = 0;
          for (let c = 0; c < n; c++) {
            const p = comps[c];
            const dx = x - p.cx, dy = y - p.cy;
            v += p.a * Math.exp(-(dx * dx + dy * dy) * p.k);
          }
          vals[k++] = v;
        }
      }
    }

    // Marching squares for one level, appended to the current path.
    function trace(L) {
      for (let j = 0; j < ny - 1; j++) {
        const y = j * cell;
        for (let i = 0; i < nx - 1; i++) {
          const k = j * nx + i;
          const a = vals[k], b = vals[k + 1], c = vals[k + nx + 1], d = vals[k + nx];
          const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          const x = i * cell;
          const tx = x + cell * (L - a) / (b - a), ty = y;            // top edge
          const rx = x + cell, ry = y + cell * (L - b) / (c - b);      // right edge
          const bx = x + cell * (L - d) / (c - d), by = y + cell;      // bottom edge
          const lx = x, ly = y + cell * (L - a) / (d - a);             // left edge
          switch (idx) {
            case 1: case 14: seg(lx, ly, bx, by); break;
            case 2: case 13: seg(bx, by, rx, ry); break;
            case 3: case 12: seg(lx, ly, rx, ry); break;
            case 4: case 11: seg(tx, ty, rx, ry); break;
            case 6: case 9: seg(tx, ty, bx, by); break;
            case 7: case 8: seg(tx, ty, lx, ly); break;
            case 5: {
              if ((a + b + c + d) / 4 > L) { seg(tx, ty, lx, ly); seg(bx, by, rx, ry); }
              else { seg(tx, ty, rx, ry); seg(lx, ly, bx, by); }
              break;
            }
            case 10: {
              if ((a + b + c + d) / 4 > L) { seg(tx, ty, rx, ry); seg(lx, ly, bx, by); }
              else { seg(tx, ty, lx, ly); seg(bx, by, rx, ry); }
              break;
            }
          }
        }
      }
    }
    function seg(x1, y1, x2, y2) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }

    function draw(now) {
      const t = (now - start) / 1000;
      const intro = reduceMotion ? 1 : Math.min(1, t / 2.4);
      const grow = 1 - Math.pow(1 - intro, 3); // the surface rises out of flat water
      pointer.x += (pointer.tx - pointer.x) * 0.12;
      pointer.y += (pointer.ty - pointer.y) * 0.12;
      pointer.amp += (pointer.target - pointer.amp) * 0.06;

      sample(reduceMotion ? 12 : t, grow);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1;
      ctx.lineJoin = 'round';
      for (let li = 0; li < LEVELS.length; li++) {
        const L = LEVELS[li];
        ctx.beginPath();
        trace(L);
        if (L >= HIGH) {
          ctx.strokeStyle = 'rgba(111, 220, 193, ' + (0.35 + 0.25 * (L - HIGH) / 0.5).toFixed(3) + ')';
        } else {
          ctx.strokeStyle = 'rgba(120, 170, 190, ' + (0.10 + 0.22 * li / LEVELS.length).toFixed(3) + ')';
        }
        ctx.stroke();
      }
    }

    function loop(now) {
      raf = 0;
      if (!running) return;
      if (now - last >= 33) { // about 30 frames a second is plenty for slow drift
        last = now;
        draw(now);
      }
      raf = requestAnimationFrame(loop);
    }
    function play() {
      if (reduceMotion || running || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(loop);
    }
    function pause() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    resize();
    if (reduceMotion) {
      draw(performance.now());
    } else {
      play();
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        pointer.tx = e.clientX - r.left;
        pointer.ty = e.clientY - r.top;
        if (pointer.target === 0) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
        pointer.target = 1;
      });
      hero.addEventListener('pointerleave', () => { pointer.target = 0; });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
          if (visible) play(); else pause();
        }).observe(hero);
      }
      document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else play(); });
    }
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { resize(); draw(performance.now()); }, 120);
    });
  }

  /* ---------- 2 and 3. Frames that fit their diagram ---------- */

  // Diagrams are same-origin, so the frame can read the diagram's height and
  // follow it. SeeCode caps a diagram at 82% of its window's height, which
  // inside a frame would shrink it to whatever height the frame started at,
  // so the cap is lifted first. If the frame can't be read (opened from
  // disk), the CSS height stays.
  function fitFrame(frame, min) {
    frame.addEventListener('load', () => {
      let doc;
      try { doc = frame.contentDocument; } catch (e) { return; }
      if (!doc || !doc.body) return;
      if (!doc.getElementById('site-fit')) {
        const style = doc.createElement('style');
        style.id = 'site-fit';
        style.textContent = 'body.sc-embed .sc-stage > .sc-svg{max-height:none}';
        doc.head.appendChild(style);
      }
      const fit = () => { frame.style.height = Math.max(min, Math.ceil(doc.body.scrollHeight)) + 'px'; };
      fit();
      const RO = frame.contentWindow && frame.contentWindow.ResizeObserver;
      if (RO) new RO(fit).observe(doc.body);
    });
  }

  function breakdowns() {
    const tabs = Array.from(document.querySelectorAll('.picker [role="tab"]'));
    const frame = document.getElementById('diagram');
    const full = document.getElementById('diagram-full');
    const panel = document.getElementById('panel');
    if (!tabs.length || !frame) return;
    fitFrame(frame, 200);

    function select(tab, focus) {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const text = document.getElementById(t.dataset.text);
        if (text) text.hidden = !on;
      });
      panel.setAttribute('aria-labelledby', tab.id);
      const slug = tab.dataset.diagram;
      frame.title = 'Diagram: ' + tab.querySelector('.pick-title').textContent;
      // Setting the source again replays the diagram's build.
      frame.src = 'diagrams/' + slug + '.html?embed=1&theme=dark';
      full.href = 'diagrams/' + slug + '.html?theme=dark';
      if (focus) tab.focus();
      if (tab.scrollIntoView && tab.parentElement.scrollWidth > tab.parentElement.clientWidth) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        let next = -1;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        select(tabs[next], true);
      });
    });
  }

  function careerTimeline() {
    const frame = document.querySelector('.timeline[data-src]');
    if (!frame) return;
    const wide = window.matchMedia('(min-width: 641px)');
    fitFrame(frame, 160);
    const load = () => { if (!frame.src && wide.matches) frame.src = frame.dataset.src; };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) { load(); if (frame.src) io.disconnect(); }
      }, { rootMargin: '400px 0px' });
      io.observe(frame.parentElement);
      wide.addEventListener && wide.addEventListener('change', load);
    } else {
      load();
    }
  }

  function headerRule() {
    const top = document.querySelector('.top');
    if (!top) return;
    const set = () => top.classList.toggle('scrolled', window.scrollY > 8);
    set();
    window.addEventListener('scroll', set, { passive: true });
  }

  const canvas = document.querySelector('.field');
  if (canvas) isolineField(canvas);
  breakdowns();
  careerTimeline();
  headerRule();
})();
