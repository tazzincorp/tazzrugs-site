/* Newsletter signup (Netlify form "newsletter") */
(() => {
  'use strict';
  const form = document.getElementById('newsletterForm');
  if (!form) return;
  const set = (sel, v) => { const e = document.querySelector(sel); if (e && v) e.textContent = v; };
  const status = document.getElementById('newsletterStatus');
  let content = {};
  function apply(src) {
    if (!src || typeof src !== 'object') return;
    content = { ...content, ...src };
    set('#newsletterEyebrow', content.eyebrow);
    set('#newsletterHeading', content.heading);
    set('#newsletterText', content.text);
    const em = document.getElementById('newsletterEmail');
    if (em && content.placeholder) em.placeholder = content.placeholder;
    set('#newsletterSubmit', content.button_label);
  }
  fetch('./content/site.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
    const base = (d && d.newsletter) || (window.TAZZ_DEFAULTS && window.TAZZ_DEFAULTS.site && window.TAZZ_DEFAULTS.site.newsletter) || {};
    apply(base);
    if (window.TAZZ_SITE && window.TAZZ_SITE.newsletter) apply(window.TAZZ_SITE.newsletter);
  });
  window.addEventListener('tazz:site-updated', e => {
    if (e?.detail?.newsletter) apply(e.detail.newsletter);
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const btn = document.getElementById('newsletterSubmit');
    if (location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      status.textContent = 'Preview: signup is ready and will be saved by Netlify Forms once the site is deployed.'; status.className = 'newsletter-status success'; return;
    }
    btn.disabled = true;
    try {
      const body = new URLSearchParams(new FormData(form)).toString();
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!r.ok) throw new Error('Signup failed (' + r.status + ')');
      form.reset(); status.textContent = (content && content.success_text) || "Thanks for signing up!"; status.className = 'newsletter-status success';
    } catch (err) {
      console.error(err); status.textContent = 'Signup could not be sent. Please try again or email tazzrugs@gmail.com.'; status.className = 'newsletter-status error';
    } finally { btn.disabled = false; }
  });
})();
