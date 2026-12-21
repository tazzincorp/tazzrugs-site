/* TAZZRUGS process section animation: letters, numbers and yarn edges start white; a multicolor
   sweep moves left to right from step 01 to step 04; each part keeps its color; at the right end
   everything turns white and restarts from the left immediately. */
(() => {
  'use strict';
  const host = document.getElementById('processSteps');
  if (!host) return;
  const NS = 'http://www.w3.org/2000/svg';
  const WHITE = [255, 255, 255];
  const BAND = [[196, 130, 255], [90, 230, 140], [100, 170, 255], [255, 105, 105]];
  const SWEEP = 6.8; // seconds per cycle, same as the approved preview
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function bandColor(p) { const x = ((p * 4) % 1) * 4; const i = Math.min(3, Math.floor(x)); return lerp(BAND[i], BAND[(i + 1) % 4], x - i); }
  function colorAt(p, front) {
    const local = (front - p * 0.97) / 0.015;
    if (local <= 0) return WHITE;
    const target = bandColor(p);
    return local >= 1 ? target : lerp(WHITE, target, local);
  }
  const rgb = c => 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';

  let steps = [], chars = [], edges = [], raf = 0, start = 0, visible = true, dirty = true, pausedAt = 0;

  function splitText(el) {
    const text = el.textContent;
    el.textContent = '';
    for (const ch of text) {
      if (ch === ' ') { el.appendChild(document.createTextNode(' ')); continue; }
      const s = document.createElement('span'); s.className = 'yarn-ch'; s.textContent = ch; el.appendChild(s);
    }
  }

  function build() {
    steps = Array.from(host.querySelectorAll('.thread-step'));
    chars = []; edges = [];
    const n = steps.length || 1;
    steps.forEach((step, i) => {
      const num = step.querySelector('span'); if (num) num.classList.add('yarn-num');
      [num, step.querySelector('h3'), step.querySelector('p')].forEach(el => { if (el && !el.querySelector('.yarn-ch')) splitText(el); });
      const list = Array.from(step.querySelectorAll('.yarn-ch'));
      list.forEach((el, j) => chars.push({ el, i, j, m: list.length, p: 0 }));
      let svg = step.querySelector('.yarn-edge');
      if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'yarn-edge'); svg.setAttribute('aria-hidden', 'true'); step.appendChild(svg); }
      edges.push({ step, svg, i, segs: [] });
    });
    chars.forEach(c => { c.p = (c.i + (c.m > 1 ? c.j / (c.m - 1) : 0)) / n; });
    layout();
  }

  function roundedRect(w, h, r, inset) {
    const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset;
    return 'M' + (x0 + r) + ',' + y0 + 'H' + (x1 - r) + 'A' + r + ',' + r + ' 0 0 1 ' + x1 + ',' + (y0 + r) + 'V' + (y1 - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x1 - r) + ',' + y1 + 'H' + (x0 + r) + 'A' + r + ',' + r + ' 0 0 1 ' + x0 + ',' + (y1 - r) + 'V' + (y0 + r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x0 + r) + ',' + y0 + 'Z';
  }

  function layout() {
    const n = steps.length || 1;
    edges.forEach(e => {
      const w = e.step.offsetWidth + 4, h = e.step.offsetHeight + 4;
      e.svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      e.svg.innerHTML = '';
      const d = roundedRect(w, h, 11, 3);
      const base = document.createElementNS(NS, 'path'); base.setAttribute('d', d);
      e.svg.appendChild(base);
      const len = base.getTotalLength();
      const segLen = 9, count = Math.max(8, Math.round(len / segLen));
      const left = e.step.getBoundingClientRect().left;
      const width = e.step.offsetWidth || 1;
      e.segs = [];
      for (let k = 0; k < count; k++) {
        const a = (k * len) / count, b = ((k + 1) * len) / count + 0.6;
        const seg = document.createElementNS(NS, 'path');
        seg.setAttribute('d', d); seg.setAttribute('pathLength', String(len));
        seg.setAttribute('stroke-dasharray', '0 ' + a + ' ' + (Math.min(b, len) - a) + ' ' + len);
        seg.setAttribute('stroke-width', '3');
        seg.setAttribute('stroke', '#fff');
        e.svg.appendChild(seg);
        const mid = base.getPointAtLength((a + b) / 2);
        const fx = Math.min(1, Math.max(0, (mid.x - 2) / width));
        e.segs.push({ el: seg, p: (e.i + fx) / n, last: '' });
        if (k % 3 === 0) { // twisted-fiber texture: short darker dashes crossing the strand
          const t = document.createElementNS(NS, 'path');
          t.setAttribute('d', d); t.setAttribute('pathLength', String(len));
          t.setAttribute('stroke-dasharray', '0 ' + (a + 1.2) + ' 1.3 ' + len);
          t.setAttribute('stroke-width', '3.4'); t.setAttribute('stroke', 'rgba(0,0,0,.38)');
          e.svg.appendChild(t);
        }
      }
      e.svg.removeChild(base);
    });
    dirty = true;
  }

  function paint(front) {
    chars.forEach(c => { const v = rgb(colorAt(c.p, front)); if (v !== c.last) { c.el.style.color = v; c.last = v; } });
    edges.forEach(e => e.segs.forEach(s => { const c = rgb(colorAt(s.p, front)); if (c !== s.last) { s.el.setAttribute('stroke', c); s.last = c; } }));
  }
  function paintWhite() {
    chars.forEach(c => { c.el.style.color = '#fff'; c.last = ''; });
    edges.forEach(e => e.segs.forEach(s => { s.el.setAttribute('stroke', '#fff'); s.last = 'rgb(255, 255, 255)'; }));
  }

  function frame(now) {
    raf = 0;
    if (reduced.matches) { paintWhite(); return; }
    if (!visible || document.hidden) return;
    if (document.body.classList.contains('pause-all-motion')) { pausedAt = now; return; }
    if (pausedAt) { start += now - pausedAt; pausedAt = 0; }
    const t = (now - start) / 1000;
    paint((t % SWEEP) / SWEEP);
    raf = requestAnimationFrame(frame);
  }
  function run() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (reduced.matches) { paintWhite(); return; }
    if (!start) start = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function watchPause() {
    new MutationObserver(() => { if (!document.body.classList.contains('pause-all-motion') && !raf) run(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  const mo = new MutationObserver(() => { build(); run(); });
  function init() {
    mo.observe(host, { childList: true });
    build();
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) run(); }).observe(host);
    if ('ResizeObserver' in window) { let last = ''; new ResizeObserver(() => { const key = steps.map(s => s.offsetWidth + 'x' + s.offsetHeight).join(','); if (key !== last) { last = key; layout(); if (reduced.matches) paintWhite(); } }).observe(host); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layout(); if (reduced.matches) paintWhite(); });
    watchPause();
    reduced.addEventListener('change', run);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    run();
  }
  const later = () => ('requestIdleCallback' in window) ? requestIdleCallback(init, { timeout: 2500 }) : setTimeout(init, 1200);
  const startLater = () => setTimeout(later, 800);
  if (document.readyState === 'complete') startLater(); else window.addEventListener('load', startLater);
})();
