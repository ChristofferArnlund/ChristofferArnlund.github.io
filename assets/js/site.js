// Christoffer Arnlund: site behavior.
// The hero drawing lives in hero-art.js.
// 1. The breakdowns viewer: tabs that load SeeCode diagrams into one frame.
// 2. Small things: frame sizing, the lazy career timeline, the header rule.
(function () {
  'use strict';


  /* ---------- 1 and 2. Frames that fit their diagram ---------- */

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

  breakdowns();
  careerTimeline();
  headerRule();
})();
