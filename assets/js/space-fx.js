/* TAZZRUGS phone-only space effects (round 4).
   Layering back to front: original animated galaxy -> 3-layer parallax twinkling starfield (warp-speed streak intro removed).
   All overlays are transparent. Phones only (max-width 47.99rem). */
(() => {
  'use strict';
  const phone = matchMedia('(max-width: 47.99rem)');
  if (!phone.matches) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.querySelector('.space-bg');
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  // Settings: content/site.json (theme.warp_intro, theme.star_twinkle, theme.star_density); embedded defaults as fallback.
  async function getTheme() {
    const fallback = (window.TAZZ_DEFAULTS && window.TAZZ_DEFAULTS.site && window.TAZZ_DEFAULTS.site.theme) || {};
    try {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => ctl && ctl.abort(), 600);
      const r = await fetch('./content/site.json', { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      clearTimeout(timer);
      if (!r.ok) return fallback;
      const j = await r.json();
      return (j && j.theme) || fallback;
    } catch (_) { return fallback; }
  }

  /* Warp-speed streak intro removed at owner request. */

  /* ---------- 3-layer parallax twinkling starfield ---------- */
  // counts are for a 390x844 phone and scale with screen area; star_density scales every layer.
  const LAYERS = [
    { name: 'far',  n: 190, rMin: 0.42, rMax: 0.68, bMin: 0.40, bMax: 0.66, speed: 3.2,  glow: 0 },
    { name: 'mid',  n: 80,  rMin: 0.66, rMax: 1.00, bMin: 0.55, bMax: 0.80, speed: 7.0,  glow: 0 },
    { name: 'near', n: 26,  rMin: 1.05, rMax: 1.55, bMin: 0.78, bMax: 1.00, speed: 14.0, glow: 1 }
  ];
  const DIR_X = 0.92, DIR_Y = 0.39; // same gentle direction (down-right) for all layers
  function startStars(theme) {
    if (!host) return;
    const density = clamp(theme.star_density == null ? 1 : Number(theme.star_density), 0, 2);
    if (!(density > 0)) return;
    const twinkleOn = theme.star_twinkle !== false && !reduced;
    const canvas = document.createElement('canvas');
    canvas.className = 'star-fx';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    const size = () => {
      const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight;
      if (w === W && h === H) return false;
      W = w; H = h; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); return true;
    };
    size();
    const areaScale = clamp((innerWidth * innerHeight) / (390 * 844), 0.7, 1.4);
    const rnd = Math.random, stars = [], counts = {};
    LAYERS.forEach(L => {
      const n = Math.round(L.n * areaScale * density);
      counts[L.name] = n;
      for (let i = 0; i < n; i++) {
        const cr = rnd();
        stars.push({
          x: rnd(), y: rnd(), speed: L.speed, glow: L.glow,
          r: L.rMin + rnd() * (L.rMax - L.rMin),
          b: L.bMin + rnd() * (L.bMax - L.bMin),
          tw: rnd() < 0.65,
          per: 2.8 + rnd() * 5.2, ph: rnd() * Math.PI * 2,
          c: cr < 0.68 ? '255,250,244' : cr < 0.91 ? '255,222,150' : '255,186,206'
        });
      }
    });
    canvas.dataset.layers = JSON.stringify(counts);
    window.__tazzStarLayers = counts;
    // drift is integrated over active time only, so pausing freezes the stars in place
    let drift = 0, lastNow = 0;
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const px = ((s.x * W + DIR_X * s.speed * drift) % W + W) % W;
        const py = ((s.y * H + DIR_Y * s.speed * drift) % H + H) % H;
        const tw = twinkleOn && s.tw ? 0.62 + 0.38 * Math.sin(drift * Math.PI * 2 / s.per + s.ph) : 1;
        const a = s.b * tw;
        const X = px * dpr, Y = py * dpr, R = s.r * dpr;
        if (s.glow) { ctx.fillStyle = 'rgba(' + s.c + ',' + (a * 0.18).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(X, Y, R * 2.4, 0, 6.2832); ctx.fill(); }
        ctx.fillStyle = 'rgba(' + s.c + ',' + a.toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(X, Y, R, 0, 6.2832); ctx.fill();
      }
    }
    let running = false, raf = 0, lastDraw = 0;
    function loop(now) {
      raf = 0;
      if (!running) return;
      if (now - lastDraw >= 33) {
        lastDraw = now;
        if (lastNow) drift += Math.min(0.2, (now - lastNow) / 1000);
        lastNow = now;
        draw();
      }
      raf = requestAnimationFrame(loop);
    }
    const canRun = () => twinkleOn && !document.hidden && !document.body.classList.contains('pause-all-motion');
    function sync() {
      const want = canRun();
      if (want && !running) { running = true; lastNow = 0; if (!raf) raf = requestAnimationFrame(loop); }
      else if (!want && running) { running = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } draw(); }
    }
    draw();
    sync();
    document.addEventListener('visibilitychange', sync);
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    let rt = 0;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (size()) draw(); }, 150); }, { passive: true });
    // fade in while the warp is still flying out
    const delay = 150;
    setTimeout(() => canvas.classList.add('on'), delay);
  }

  async function init() {
    const theme = await getTheme();
    startStars(theme);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
