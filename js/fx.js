// Motion for the site. Enhancement only: without this file every element is fully
// visible and usable.
//
// Under the visitor's "reduce motion" setting, nothing moves on scroll and nothing
// tilts; items simply fade in. The platforms strip keeps drifting slowly (flat, no 3D)
// because the owner wants it always running, and it has a Pause button for anyone who
// needs it still.
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var root = document.documentElement;
  root.classList.add(reduce ? 'fx-calm' : 'fx-on');

  // ---- platforms strip pause button ----
  each('[data-where-pause]', function (btn) {
    var band = btn.closest('.yae-where');
    btn.addEventListener('click', function () {
      var paused = band.classList.toggle('paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.textContent = paused ? 'Play' : 'Pause';
    });
  });

  if (!('IntersectionObserver' in window)) return;
  var once = function (els, fn, opts) {
    if (!els.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        fn(e.target);
      });
    }, opts || { rootMargin: '0px 0px -6% 0px', threshold: 0.1 });
    els.forEach(function (el) { io.observe(el); });
  };

  // ---- reveal (3D rise, or a plain fade under reduced motion) ----
  var REVEAL = '.cards > *, .steps > *, .stats > *, .brand-wall > li, .ha-door, .section-head, .case-result, .prose > h2, .cta-band, .faq details';
  var below = window.innerHeight * 0.9;
  var pending = [];
  each(REVEAL, function (el) {
    // Anything already on screen is left alone: hiding it now would only flash.
    if (el.getBoundingClientRect().top < below) return;
    var siblings = el.parentNode ? el.parentNode.children : [el];
    var i = Array.prototype.indexOf.call(siblings, el);
    el.style.setProperty('--fx-delay', Math.min(Math.max(i, 0), 6) * 70 + 'ms');
    el.classList.add('fx-r', 'fx-hide');
    pending.push(el);
  });
  once(pending, function (el) { el.classList.remove('fx-hide'); });

  if (reduce) return;

  // ---- numbers count up when they come into view ----
  // Every number inside a stat counts from zero at once, so "100 → 5,000" and
  // "₹25–30k → ₹80–90 lakh" keep their shape while they run.
  var stats = [];
  each('.stat .n', function (el) {
    if (!/\d/.test(el.textContent) || el.children.length) return;
    stats.push(el);
  });
  once(stats, function (el) {
    var final = el.textContent;
    var parts = final.split(/(\d[\d,]*(?:\.\d+)?)/);
    el.style.minHeight = el.offsetHeight + 'px';
    var start = performance.now(), DUR = 1400;
    var fmt = function (n, src) {
      var dec = (src.split('.')[1] || '').length;
      var v = n.toFixed(dec);
      return src.indexOf(',') >= 0 ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: dec }) : v;
    };
    (function tick(now) {
      var t = Math.min(1, (now - start) / DUR);
      var k = 1 - Math.pow(1 - t, 3);
      if (t >= 1) { el.textContent = final; el.style.minHeight = ''; return; }
      el.textContent = parts.map(function (p, i) {
        return i % 2 ? fmt(parseFloat(p.replace(/,/g, '')) * k, p) : p;
      }).join('');
      requestAnimationFrame(tick);
    })(start);
  }, { threshold: 0.6 });

  // ---- tilt (mouse only) ----
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  each('.card, .step, .stat, .ha-door, .brand-wall > li', function (el) {
    // A card that holds a form must not move under someone who is typing into it.
    if (el.querySelector('input, select, textarea')) return;
    el.classList.add('fx-tilt');
    var frame = 0;
    el.addEventListener('pointermove', function (ev) {
      if (frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        var r = el.getBoundingClientRect();
        var x = (ev.clientX - r.left) / r.width;
        var y = (ev.clientY - r.top) / r.height;
        // Wide cards tilt less: the same angle swings a wide card's far edge much further.
        var max = Math.max(2, Math.min(7, 2400 / r.width));
        el.style.setProperty('--rx', ((0.5 - y) * max).toFixed(2) + 'deg');
        el.style.setProperty('--ry', ((x - 0.5) * max).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      });
    });
    el.addEventListener('pointerleave', function () {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });
})();
