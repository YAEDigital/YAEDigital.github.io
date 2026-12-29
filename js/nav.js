// Remember campaign tags from the first page, so the lead form can use them. Not on tool pages (no tracking there).
(function () {
  if (location.pathname.indexOf('/tools/') === 0) return;
  var q = new URLSearchParams(location.search);
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (k) {
    if (q.get(k)) try { sessionStorage.setItem(k, q.get(k)); } catch (e) {}
  });
})();

// Menus. Without JS the nav is simply always visible (see .js rules in global.css).
(function () {
  var btn = document.querySelector('[data-menu-btn]');
  var nav = document.querySelector('[data-nav]');
  if (!btn || !nav) return;
  var items = nav.querySelectorAll('.has-sub');
  function tog(li) { return li.querySelector('[data-sub-btn]'); }
  function setSub(li, open) {
    li.classList.toggle('sub-open', open);
    tog(li).setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function phone(li) { return getComputedStyle(tog(li)).display !== 'none'; }
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  Array.prototype.forEach.call(items, function (li) {
    tog(li).addEventListener('click', function () { setSub(li, !li.classList.contains('sub-open')); });
    li.addEventListener('mouseleave', function () {
      if (!li.contains(document.activeElement)) li.classList.remove('sub-closed');
    });
    li.addEventListener('focusout', function (e) {
      if (!e.relatedTarget || !li.contains(e.relatedTarget)) li.classList.remove('sub-closed');
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var hit = false;
    Array.prototype.forEach.call(items, function (li) {
      var focused = li.contains(document.activeElement);
      if (phone(li)) {
        if (focused && li.classList.contains('sub-open')) {
          setSub(li, false);
          tog(li).focus();
          hit = true;
        }
      } else if ((focused || li.matches(':hover')) && !li.classList.contains('sub-closed')) {
        li.classList.add('sub-closed');
        if (focused) li.querySelector(':scope > a').focus();
        hit = true;
      }
    });
    if (hit) return;
    if (nav.classList.contains('open')) {
      nav.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      btn.focus();
    }
  });
})();
