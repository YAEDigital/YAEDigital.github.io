/* YAE Digital showcase layer for the Tender Buds sample site.
   Not part of the school's website: keeps the "preview" banner pinned above the
   site's own sticky header, and opens a contact pop-up once per visit. */
(function () {
  var DELAY_MS = 5000;
  var WA = "919371100053";
  var PHONE = "+91 93711 00053";
  var PHONE_E164 = "+919371100053";
  var EMAIL = "hello@yaedigital.com";
  var WA_MSG = "Hi YAE Digital, I saw the Tender Buds website you built and I'd like one for my nursery.";

  var css = [
    ".yae-banner{position:sticky;top:0;z-index:80}",
    ".yae-pop{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(20,28,18,.55);opacity:0;transition:opacity .25s}",
    ".yae-pop.on{opacity:1}",
    ".yae-card{position:relative;width:100%;max-width:420px;background:#FFF9F0;color:#23311F;border-radius:20px;padding:28px 24px 22px;box-shadow:0 20px 60px rgba(0,0,0,.3);font:16px/1.5 'Nunito Sans',system-ui,sans-serif;text-align:center;transform:translateY(12px);transition:transform .25s}",
    ".yae-pop.on .yae-card{transform:none}",
    ".yae-card:focus{outline:none}",
    ".yae-card h2{font:600 24px/1.25 'Fredoka',ui-rounded,system-ui,sans-serif;margin:0 0 8px}",
    ".yae-card p{margin:0 0 18px;color:#5A6656}",
    ".yae-x{position:absolute;top:10px;right:12px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;font-size:24px;line-height:1;color:#5A6656;cursor:pointer}",
    ".yae-x:hover{background:#E8E1D3}",
    ".yae-btn{display:block;margin:0 0 10px;padding:12px 16px;border-radius:999px;font-weight:800;text-decoration:none}",
    ".yae-wa{background:#1F8A4C;color:#fff}",
    ".yae-call{background:#F2A93B;color:#23311F}",
    ".yae-mail{border:2px solid #E8E1D3;color:#23311F}",
    ".yae-btn:hover{filter:brightness(1.06)}",
    "@media (prefers-reduced-motion:reduce){.yae-pop,.yae-card{transition:none}}"
  ].join("");
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  /* Keep the site's own sticky header (.top) and anchor jumps clear of the banner. */
  var banner = document.querySelector(".yae-banner");
  function fit() {
    if (!banner) return;
    var h = banner.offsetHeight;
    var top = document.querySelector(".top");
    if (top) top.style.top = h + "px";
    document.documentElement.style.scrollPaddingTop = (h + (top ? top.offsetHeight + 10 : 10)) + "px";
  }
  fit();
  window.addEventListener("resize", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);

  /* Contact pop-up: once per browser session. */
  var KEY = "yae-pop-seen";
  try { if (sessionStorage.getItem(KEY)) return; } catch (e) {}

  setTimeout(function () {
    try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
    var last = document.activeElement;
    var pop = document.createElement("div");
    pop.className = "yae-pop";
    pop.innerHTML =
      '<div class="yae-card" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="yae-pop-t">' +
      '<button class="yae-x" type="button" aria-label="Close">&times;</button>' +
      '<h2 id="yae-pop-t">Want a website like this for your nursery?</h2>' +
      "<p>YAE Digital built this for Tender Buds. We can build one for your school too, ready before admissions season.</p>" +
      '<a class="yae-btn yae-wa" target="_blank" rel="noopener" href="https://wa.me/' + WA + "?text=" + encodeURIComponent(WA_MSG) + '">WhatsApp us</a>' +
      '<a class="yae-btn yae-call" href="tel:' + PHONE_E164 + '">Call ' + PHONE + "</a>" +
      '<a class="yae-btn yae-mail" href="mailto:' + EMAIL + "?subject=" + encodeURIComponent("A website for our nursery") + '">' + EMAIL + "</a>" +
      "</div>";
    document.body.appendChild(pop);
    requestAnimationFrame(function () { pop.classList.add("on"); });

    function close() {
      pop.classList.remove("on");
      document.removeEventListener("keydown", onKey);
      setTimeout(function () { pop.remove(); }, 250);
      if (last && last.focus) last.focus();
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    pop.querySelector(".yae-x").addEventListener("click", close);
    pop.addEventListener("click", function (e) { if (e.target === pop) close(); });
    document.addEventListener("keydown", onKey);
    pop.querySelector(".yae-card").focus();
  }, DELAY_MS);
})();
