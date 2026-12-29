// Lead form submit logic.
// - No endpoint configured: open WhatsApp with a pre-filled message.
// - Endpoint configured (Google Apps Script web app): cross-origin form POST, 20 s timeout.
//   Go to /thank-you.html only if the reply is OK and its text is exactly "saved".
// - Anything else: show the WhatsApp link. Never mailto.
(function () {
  if (window.__yaeLeadInit) return;
  window.__yaeLeadInit = true;
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var MIN_MS = 3000;
  var TIMEOUT_MS = 20000;
  var SUCCESS = 'saved'; // must match apps-script/Code.gs

  function store(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }

  var params = new URLSearchParams(location.search);
  UTM.forEach(function (k) { if (params.get(k)) store(k, params.get(k)); });

  function waUrl(num, text) { return 'https://wa.me/' + num + '?text=' + encodeURIComponent(text); }

  function message(f) {
    var intro = f.getAttribute('data-wa-intro') || 'Hi YAE Digital, I would like a free audit.';
    var g = function (n) { var e = f.elements[n]; return e && e.value ? e.value.trim() : ''; };
    var ch = Array.prototype.slice.call(f.querySelectorAll('input[name^="channel-"]:checked')).map(function (c) { return c.value; }).join(', ');
    var lines = [intro];
    if (g('name')) lines.push('Name: ' + g('name'));
    if (g('brand')) lines.push('Brand: ' + g('brand'));
    if (g('whatsapp')) lines.push('WhatsApp: ' + g('whatsapp'));
    if (g('email')) lines.push('Email: ' + g('email'));
    if (g('store_url')) lines.push('Store link: ' + g('store_url'));
    if (ch) lines.push('I sell on: ' + ch);
    if (g('sales_band')) lines.push('Monthly sales: ' + g('sales_band'));
    if (g('message')) lines.push('Note: ' + g('message'));
    return lines.join('\n');
  }

  function status(f, html) {
    var s = f.querySelector('.form-status');
    if (!s) return;
    s.hidden = false;
    s.innerHTML = html;
  }

  function init(f) {
    var num = f.getAttribute('data-wa') || '919185028110';
    UTM.forEach(function (k) { if (f.elements[k]) f.elements[k].value = load(k); });
    var btn = f.querySelector('button[type=submit]');
    var sentKey = '';
    var sentId = '';

    // Coming back with the Back button can restore the page mid-send: reset it.
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      if (btn) btn.disabled = false;
      var s = f.querySelector('.form-status');
      if (s) s.hidden = true;
    });

    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var elapsed = Math.round(performance.now()); // since page load, immune to a wrong visitor clock
      if (f.elements.company_url && f.elements.company_url.value) {
        location.href = '/thank-you.html'; // bot: pretend it worked
        return;
      }
      if (!f.checkValidity()) {
        f.reportValidity();
        return;
      }
      if (elapsed < MIN_MS) {
        status(f, 'One moment, then press the button again.');
        return;
      }
      if (f.elements.elapsed_ms) f.elements.elapsed_ms.value = String(elapsed);

      var endpoint = f.getAttribute('data-endpoint') || '';
      var link = waUrl(num, message(f));
      var fallback = 'Could not send the form. Try again, or <a href="' + link + '">message us on WhatsApp instead</a>.';

      if (!endpoint) {
        status(f, 'Opening WhatsApp. If nothing opens, <a href="' + link + '">tap here</a>.');
        window.open(link, '_blank', 'noopener');
        return;
      }

      var body = new URLSearchParams();
      var seen = {};
      Array.prototype.forEach.call(f.elements, function (el) {
        if (!el.name || el.name.indexOf("channel-") === 0 || seen[el.name]) return;
        if (el.type === 'checkbox') return;
        seen[el.name] = 1;
        body.append(el.name, el.value);
      });
      var ch = Array.prototype.slice.call(f.querySelectorAll('input[name^="channel-"]:checked')).map(function (c) { return c.value; }).join(',');
      body.set('channels', ch);

      // Same answers sent again (for example after a timeout) keep the same id,
      // so the script can skip a row it has already saved.
      var key = new URLSearchParams(body);
      key.delete('elapsed_ms');
      if (key.toString() !== sentKey) {
        sentKey = key.toString();
        sentId = 's' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      }
      body.set('submission_id', sentId);

      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, TIMEOUT_MS);
      if (btn) btn.disabled = true;
      status(f, 'Sending...');
      // A plain form POST with no custom headers needs no CORS preflight, which Apps Script
      // cannot answer. It replies through a redirect, which fetch follows by default.
      // Never use no-cors: it hides the reply, so a lost lead would look sent.
      fetch(endpoint, { method: 'POST', body: body, redirect: 'follow', signal: ctl.signal })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (text) {
          clearTimeout(timer);
          if (text.trim() !== SUCCESS) throw new Error('Not saved');
          location.href = '/thank-you.html';
        })
        .catch(function () {
          clearTimeout(timer);
          if (btn) btn.disabled = false;
          status(f, fallback);
        });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-lead-form]'), init);
})();
