window.dataLayer = window.dataLayer || [];
(function () {
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('dev') === '1') localStorage.setItem('mg_dev', '1');
    if (q.get('dev') === '0') localStorage.removeItem('mg_dev');
  } catch (e) {}
  var dev = false;
  try { dev = localStorage.getItem('mg_dev') === '1'; } catch (e) {}
  dev = dev || location.hostname === 'localhost';
  window.__isDev = dev;
  window.dataLayer.push({ dev_traffic: dev, traffic_type: dev ? 'internal' : 'external' });
})();

function trackEvent(eventName, params) {
  window.dataLayer.push(Object.assign({ event: eventName, dev_traffic: window.__isDev }, params || {}));
}

function setWaitlistMsg(text, ok) {
  var el = document.getElementById('waitlist-msg');
  if (!el) {
    el = document.createElement('p');
    el.id = 'waitlist-msg';
    var form = document.querySelector('.waitlist-form');
    if (form) form.after(el);
  }
  el.textContent = text;
  el.style.color = ok ? '#00ff41' : '#f87171';
}

function joinWaitlist(event) {
  event.preventDefault();
  var email = document.getElementById('email').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setWaitlistMsg((window.i18nT||function(x){return x;})('Enter a valid email.'), false); return; }
  trackEvent('waitlist_submit', { email_domain: email.split('@')[1] });
  fetch('/api/waitlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email, dev: window.__isDev })
  }).then(function (res) {
    if (res.ok) {
      trackEvent('waitlist_success', {});
      setWaitlistMsg((window.i18nT||function(x){return x;})("You're on the list."), true);
      document.getElementById('email').value = '';
    } else {
      trackEvent('waitlist_error', { status: res.status });
      setWaitlistMsg((window.i18nT||function(x){return x;})('Could not save. Email hello@1real.ai instead.'), false);
    }
  }).catch(function () {
    trackEvent('waitlist_error', { status: 0 });
    setWaitlistMsg((window.i18nT||function(x){return x;})('Could not save. Email hello@1real.ai instead.'), false);
  });
}

function copyCmd(btn) {
  var code = btn.previousElementSibling;
  if (!code) return;
  navigator.clipboard.writeText(code.textContent.trim()).then(function () {
    btn.textContent = (window.i18nT||function(x){return x;})('copied');
    setTimeout(function () { btn.textContent = (window.i18nT||function(x){return x;})('copy'); }, 2000);
  });
  trackEvent('copy_install_cmd', {});
}

var _twTimer = null;
function typewriter(el, text, speed) {
  var i = 0;
  clearTimeout(_twTimer);
  function tick() {
    if (i <= text.length) {
      el.textContent = text.slice(0, i);
      i++;
      _twTimer = setTimeout(tick, speed);
    }
  }
  tick();
}

document.addEventListener('DOMContentLoaded', function () {
  // CTA tracking
  document.querySelectorAll('a[href*="github"], a[href*="#install"]').forEach(function (link) {
    link.addEventListener('click', function () {
      trackEvent('cta_click', { cta_type: link.href.indexOf('github') > -1 ? 'github' : 'install', cta_text: link.textContent.trim() });
    });
  });

  // Smooth scroll
  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var t = document.querySelector(this.getAttribute('href'));
      if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });

  // Scroll reveal
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('[data-animate]').forEach(function (el) { observer.observe(el); });

  // Typewriter hero
  var tw = document.getElementById('typewriter');
  if (tw) {
    var heroEN = 'Your browser\'s second brain';
    typewriter(tw, (window.i18nT || function (x) { return x; })(heroEN), 55);
    document.addEventListener('mglangchange', function () {
      typewriter(tw, (window.i18nT || function (x) { return x; })(heroEN), 20);
    });
  }
});
