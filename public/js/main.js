// BLACK TECH NET - main frontend script.
// Splash screen (3s minimum), mobile nav, flag fallbacks, scroll reveal,
// network particle canvases, flash auto-dismiss, filter auto-submit, confirm dialogs.
(function () {
  'use strict';

  // ---------- shared network canvas (splash + hero) ----------
  function runNetCanvas(canvas, targetNodes) {
    if (!canvas) return { stop: function () {}, pause: function () {}, resume: function () {} };
    var ctx = canvas.getContext('2d');
    var nodes = [];
    var W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2);
    var running = true;
    var visible = true;

    function resize() {
      var rect = canvas.parentElement.getBoundingClientRect();
      W = rect.width; H = rect.height;
      canvas.width = W * DPR; canvas.height = H * DPR;
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      var target = targetNodes || Math.min(46, Math.max(24, Math.round(W / 34)));
      nodes = [];
      for (var i = 0; i < target; i++) {
        nodes.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.25, vy: (Math.random() - 0.5) * 0.25,
          r: Math.random() * 1.8 + 1,
          hue: Math.random() > 0.5 ? 200 : 262
        });
      }
    }

    function step() {
      if (!running || !visible) return;
      ctx.clearRect(0, 0, W, H);
      var i, j, a, b, dx, dy, d;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        a.x += a.vx; a.y += a.vy;
        if (a.x < -20) a.x = W + 20; if (a.x > W + 20) a.x = -20;
        if (a.y < -20) a.y = H + 20; if (a.y > H + 20) a.y = -20;
      }
      for (i = 0; i < nodes.length; i++) {
        for (j = i + 1; j < nodes.length; j++) {
          a = nodes[i]; b = nodes[j];
          dx = a.x - b.x; dy = a.y - b.y;
          d = dx * dx + dy * dy;
          if (d < 150 * 150) {
            var alpha = (1 - Math.sqrt(d) / 150) * 0.18;
            ctx.strokeStyle = 'rgba(120,140,255,' + alpha.toFixed(3) + ')';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        ctx.fillStyle = a.hue === 200 ? 'rgba(0,168,255,.7)' : 'rgba(168,85,247,.6)';
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      requestAnimationFrame(step);
    }

    resize();
    step();
    return {
      stop: function () { running = false; },
      pause: function () {
        var nowVisible = canvas.getBoundingClientRect().bottom > 0;
        if (nowVisible !== visible) {
          visible = nowVisible;
          if (visible) { running = true; requestAnimationFrame(step); }
        }
      },
      resume: function () { if (!running) { running = true; requestAnimationFrame(step); } }
    };
  }

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- splash screen (minimum 3000 ms) ----------
  (function splash() {
    var el = document.getElementById('splash');
    if (!el) return;

    // Show on: first visit of the session, refresh, back/forward, or external referrer.
    // Skip on plain internal navigation so browsing stays instant.
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var type = nav.type || 'navigate';
    var external = true;
    if (document.referrer) {
      try { external = new URL(document.referrer).origin !== location.origin; } catch (e) { /* keep true */ }
    }
    var visited = false;
    try { visited = !!sessionStorage.getItem('btn_visited'); } catch (e) { /* private mode */ }
    var show = type === 'reload' || type === 'back_forward' || external || !visited;
    try { sessionStorage.setItem('btn_visited', '1'); } catch (e) { /* ignore */ }

    if (!show) { el.remove(); return; }

    document.body.classList.add('splash-lock');
    var bar = document.getElementById('splashBar');
    var pct = document.getElementById('splashPct');
    var MIN_MS = 3000;   // splash must remain visible for at least 3 seconds
    var MAX_MS = 12000;  // absolute safety ceiling
    var start = performance.now();
    // main.js is loaded with `defer`, so the DOM is fully parsed by the time
    // this runs: the page is renderable right away and images keep loading
    // progressively behind the splash. NEVER wait for the window `load`
    // event here - on slow mobile connections it fires many seconds later,
    // which left the splash frozen at 99-100% "LOADING..." (issue reported
    // on the live site).
    var pageReady = document.readyState === 'interactive' || document.readyState === 'complete';
    window.addEventListener('DOMContentLoaded', function () { pageReady = true; });
    window.addEventListener('load', function () { pageReady = true; });
    var net = null;
    if (!reduceMotion) net = runNetCanvas(document.getElementById('splashCanvas'), 34);

    function ease(t) { return 1 - Math.pow(1 - t, 3); }
    function finish() {
      if (el.classList.contains('splash-hide')) return;
      el.classList.add('splash-hide');
      document.body.classList.remove('splash-lock');
      if (net) net.stop();
      try { document.dispatchEvent(new CustomEvent('btn:splashdone')); } catch (e) { /* older engines */ }
      setTimeout(function () { el.remove(); }, 750);
    }
    function tick() {
      if (el.classList.contains('splash-hide')) return;
      var t = performance.now() - start;
      var p = Math.min(1, t / MIN_MS);
      var v = Math.round(ease(p) * 100);
      if (bar) bar.style.width = v + '%';
      if (pct) pct.textContent = v + '%';
      if ((t >= MIN_MS && pageReady) || t >= MAX_MS) {
        if (bar) bar.style.width = '100%';
        if (pct) pct.textContent = '100%';
        setTimeout(finish, 150);
        return;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();

  // ---------- mobile navigation ----------
  var burger = document.getElementById('navBurger');
  var nav = document.getElementById('navLinks');
  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('open');
        burger.classList.remove('open');
      }
    });
  }

  // ---------- flag image fallback (emoji when SVG fails to load) ----------
  document.querySelectorAll('img.flag-img, img.flag-lg, img.flag-xl, img.flag-sm').forEach(function (img) {
    img.addEventListener('error', function () {
      var span = document.createElement('span');
      span.className = img.className + ' flag-emoji';
      span.setAttribute('aria-label', img.alt || '');
      span.textContent = img.getAttribute('data-emoji') || '\uD83C\uDFF3\uFE0F\u200D\uD83C\uDF08';
      if (img.replaceWith) img.replaceWith(span);
    });
  });

  // ---------- scroll reveal ----------
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('in-view');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in-view'); });
  }

  // ---------- flash auto dismiss ----------
  document.querySelectorAll('.alert').forEach(function (a) {
    setTimeout(function () {
      a.style.transition = 'opacity .4s, transform .4s';
      a.style.opacity = '0';
      a.style.transform = 'translateY(-6px)';
      setTimeout(function () { a.remove(); }, 450);
    }, 5200);
  });

  // ---------- auto-submit search filters ----------
  var searchForm = document.querySelector('.searchbar');
  if (searchForm) {
    searchForm.querySelectorAll('select').forEach(function (sel) {
      sel.addEventListener('change', function () { searchForm.submit(); });
    });
  }

  // ---------- confirmation dialogs ----------
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (!window.confirm(f.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  // ---------- hero network canvas ----------
  // Starts only after the splash is gone, so the two particle canvases never
  // animate at the same time (halves the animation cost during the splash).
  var heroCanvas = document.getElementById('netCanvas');
  if (heroCanvas && !reduceMotion) {
    var heroStarted = false;
    var startHero = function () {
      if (heroStarted) return;
      heroStarted = true;
      var hero = runNetCanvas(heroCanvas);
      window.addEventListener('resize', function () {
        clearTimeout(heroCanvas._rt);
        heroCanvas._rt = setTimeout(function () { hero.pause(); }, 200);
      });
      window.addEventListener('scroll', function () { hero.pause(); }, { passive: true });
    };
    var splashEl = document.getElementById('splash');
    if (splashEl) {
      document.addEventListener('btn:splashdone', startHero, { once: true });
      setTimeout(startHero, 4500); // safety net if the splash logic ever stalls
    } else {
      startHero();
    }
  }
})();
