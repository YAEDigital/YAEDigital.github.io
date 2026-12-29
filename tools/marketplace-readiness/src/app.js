/* ============================================================
   SETTINGS: edit these to rebrand the page
   ============================================================ */
const SETTINGS = {
  agencyName: "YAE Digital",
  // WhatsApp number with country code, digits only, e.g. "919876543210".
  // Leave empty to hide the WhatsApp button.
  whatsappNumber: "919185028110"
};

/* ============================================================
   RULES: one place to edit questions and platform weights
   R = required (missing it blocks you on that platform)
   H = helpful (improves the score, not a blocker)
   N = not scored for that platform
   "only" limits a question to some categories.
   ============================================================ */
const PLATFORMS = [
  { id: "amazon",  name: "Amazon" },
  { id: "blinkit", name: "Blinkit" },
  { id: "zepto",   name: "Zepto" },
  { id: "meesho",  name: "Meesho" }
];

const CATEGORIES = [
  { id: "fashion",     label: "Fashion & accessories" },
  { id: "home",        label: "Home & kitchen" },
  { id: "food",        label: "Food & beverages" },
  { id: "beauty",      label: "Beauty, personal care & health" },
  { id: "electronics", label: "Electronics & appliances" },
  { id: "other",       label: "Something else" }
];

const GROUPS = [
  { id: "papers",  title: "Business papers" },
  { id: "product", title: "Product & compliance" },
  { id: "listing", title: "Listing content" },
  { id: "ops",     title: "Operations" }
];

const QUESTIONS = [
  { id: "gst", group: "papers",
    q: "Do you have a GST registration (GSTIN) in your business name?",
    todo: "Get a GST registration",
    fix: "Register on gst.gov.in in the business name. Keep the legal name and address the same on GST, PAN, bank account and invoices, because mismatches can hold up onboarding. Meesho lets some sellers without a GSTIN sign up with a GST Enrolment ID, with limits such as in-state sales only. Check each platform's current rule.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "H" } },

  { id: "bank", group: "papers",
    q: "Do you have a PAN and a current bank account in the same business name?",
    todo: "Line up PAN and a business bank account",
    fix: "Open a current account in the business name and keep a cancelled cheque ready. Keep the names on PAN, GST and bank records matching, and check what each platform asks you to upload.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "brand", group: "papers",
    q: "Do you have brand proof: a trademark (registered or applied for) or, if you resell, an authorisation letter from the brand owner?",
    help: "Quick-commerce platforms may ask for this, and may want the registration certificate, not just an application. On Amazon it unlocks Brand Registry.",
    todo: "Get brand proof",
    fix: "File a trademark application with IP India, in the company's name and not a founder's personal name. Amazon Brand Registry accepts a registered trademark and, in some cases, a pending one. Ask each quick-commerce platform what brand proof it wants. If you resell another brand, get a signed authorisation letter from the brand owner.",
    w: { amazon: "H", blinkit: "R", zepto: "R", meesho: "N" } },

  { id: "barcode", group: "product",
    q: "Does every product variant have its own EAN-13 barcode (from GS1 India) on the pack, or an exemption the platform has granted?",
    todo: "Get GS1 barcodes for every variant",
    fix: "Buy GS1 India barcodes, one per SKU, size and pack variant, and print them on a flat part of the pack. Amazon offers a GTIN (barcode) exemption for some products. Ask each quick-commerce platform what its warehouses need before you send stock.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "N" } },

  { id: "fssai", group: "product", only: ["food"],
    q: "Do you have a valid FSSAI licence, with the number printed on the label?",
    todo: "Get an FSSAI licence on the label",
    fix: "Get the FSSAI registration or licence that applies to your business (check on foscos.fssai.gov.in) and print the licence number and logo on your packs. Platforms are meant to list only food businesses that hold one.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "beautydocs", group: "product", only: ["beauty"],
    q: "Do you have your manufacturing or import licence and recent lab test reports for each product?",
    todo: "Collect category licences and lab reports",
    fix: "Cosmetics need a manufacturing licence, or a registration certificate if imported. Supplements and baby products can fall under other rules. Keep your licences and test reports ready, and check what each platform asks for in your category.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "bis", group: "product", only: ["electronics"],
    q: "If your product falls under BIS compulsory registration (CRS) or a Quality Control Order, is it certified?",
    help: "Answer \"Yes\" if it's certified or you've confirmed it isn't covered.",
    todo: "Confirm BIS certification",
    fix: "Check the BIS CRS product list and current Quality Control Orders. If your product is covered, get the BIS registration before you sell it, mark the number on the product and keep it ready for the listing.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "label", group: "product",
    q: "Does your pack show MRP, net quantity, maker/packer name and address, month of manufacture, customer-care contact and country of origin?",
    help: "These are some of the Legal Metrology declarations for packaged goods in India.",
    todo: "Fix the pack label (Legal Metrology)",
    fix: "Check your label against the Legal Metrology (Packaged Commodities) Rules before your next print run: product name, net quantity, MRP (incl. of all taxes), unit sale price where it applies, manufacturer / packer / importer name and address, month and year of manufacture, customer-care details and, for imports, country of origin. Online listings must show most of these too.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "shelf", group: "product", only: ["food", "beauty"],
    q: "Is the expiry or best-before date printed, and can you supply stock with most of its shelf life left?",
    todo: "Plan for shelf life",
    fix: "Print expiry or best-before dates clearly and plan production so stock reaches warehouses fresh. Ask each platform for its minimum shelf-life rule for your category before you ship.",
    w: { amazon: "H", blinkit: "R", zepto: "R", meesho: "H" } },

  { id: "images", group: "listing",
    q: "Do you have at least 5 good photos per product, with the main one on a pure white background?",
    todo: "Shoot listing-ready product photos",
    fix: "As a good start, shoot at least 5 images per product: a main image on pure white, plus angles, size or scale, key features or ingredients, and a lifestyle shot. On Amazon, use at least 1000px so zoom works. Check each platform's image rules.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "H" } },

  { id: "content", group: "listing",
    q: "Are titles, key features (bullet points) and descriptions written for each product?",
    todo: "Write titles, bullets and descriptions",
    fix: "Write a clear title with the words buyers search, up to 5 key features and a short description for each product. Keep one master copy so every marketplace gets consistent content, and check each platform's current limits.",
    w: { amazon: "R", blinkit: "H", zepto: "H", meesho: "H" } },

  { id: "master", group: "listing",
    q: "Do you have one product sheet with SKU, HSN code, GST rate, MRP, weight and dimensions for every variant?",
    todo: "Build a product master sheet",
    fix: "Make one sheet with SKU, variant, EAN, HSN code, GST rate, MRP, selling price, packed weight and dimensions. Keep it ready for onboarding, and measure weights with care, because they can affect shipping fees.",
    w: { amazon: "R", blinkit: "R", zepto: "R", meesho: "R" } },

  { id: "packaging", group: "ops",
    q: "Is your packaging courier-safe: sealed, leak-proof and able to survive drops and stacking?",
    todo: "Make packaging courier-safe",
    fix: "Test a drop from about 1 metre and stack boxes on top. Use sealed lids, inner boxes or bubble wrap for fragile items and leak-proof bags for liquids. Damage in transit turns into returns and bad reviews.",
    w: { amazon: "R", blinkit: "H", zepto: "H", meesho: "R" } },

  { id: "dispatch", group: "ops",
    q: "Can you keep your top products in stock and pack orders within each platform's dispatch time?",
    todo: "Set up stock and dispatch routines",
    fix: "Keep a few weeks of stock for your best sellers and set a daily packing routine. Late dispatch and cancellations can hurt your seller rating. Check each platform's dispatch time.",
    w: { amazon: "R", blinkit: "H", zepto: "H", meesho: "R" } },

  { id: "qcsupply", group: "ops",
    q: "Can you deliver bulk stock to quick-commerce warehouses in your target cities against purchase orders?",
    todo: "Prepare for quick-commerce purchase orders",
    fix: "Quick-commerce supply can run on purchase orders, with cartons delivered to city warehouses. Check your agreement for delivery slots, minimum order quantities and payment terms, and plan transport and working capital around them.",
    w: { amazon: "N", blinkit: "R", zepto: "R", meesho: "N" } },

  { id: "returns", group: "ops",
    q: "Do you have a process for returns: who checks returned items, what gets resold and how you claim for damaged returns?",
    todo: "Set up a returns process",
    fix: "Decide who inspects returns, what can be resold, and how to raise claims for damaged or wrong items. Note each platform's claim time limit and file within it.",
    w: { amazon: "R", blinkit: "H", zepto: "H", meesho: "R" } },

  { id: "margin", group: "ops",
    q: "Have you worked out your margin per product after commission, fees, shipping, GST and expected returns?",
    todo: "Work out your real margin per product",
    fix: "Calculate net margin per SKU after commission, fixed and closing fees, shipping, GST and expected returns. Products that only work at full price rarely survive marketplace discounts and ads.",
    w: { amazon: "H", blinkit: "H", zepto: "H", meesho: "H" } }
];

const POINTS = { R: 3, H: 1, N: 0 };

/* ============================================================
   APP
   ============================================================ */
const $ = (id) => document.getElementById(id);
const state = { category: null, answers: {} };

function visibleQuestions() {
  return QUESTIONS.filter(q => !q.only || (state.category && q.only.includes(state.category)));
}

/* The page title, header and footer are plain HTML in index.html (site header). */

/* The security policy blocks inline style attributes, so bar widths are set from script. */
function applyWidths(root) {
  root.querySelectorAll("[data-w]").forEach(el => { el.style.width = el.getAttribute("data-w") + "%"; });
}

function optButtons(name, options, checked) {
  return options.map(([value, label]) =>
    `<label><input type="radio" name="${name}" value="${value}"${checked === value ? " checked" : ""}><span>${label}</span></label>`
  ).join("");
}

function renderCategories() {
  $("catOpts").innerHTML = optButtons("category", CATEGORIES.map(c => [c.id, c.label]), state.category);
}

function renderQuestions() {
  const qs = visibleQuestions();
  $("qCount").textContent = qs.length + 1; // + category
  $("groups").innerHTML = GROUPS.map(g => {
    const items = qs.filter(q => q.group === g.id);
    if (!items.length) return "";
    return `<h2>${g.title}</h2>` + items.map(q => `
      <fieldset class="card${state.answers[q.id] ? " done" : ""}" data-q="${q.id}">
        <legend>${q.q}</legend>
        ${q.help ? `<p class="help">${q.help}</p>` : `<div class="gap"></div>`}
        <div class="opts">${optButtons(q.id, [["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]], state.answers[q.id])}</div>
      </fieldset>`).join("");
  }).join("");
  updateProgress();
}

function updateProgress() {
  const qs = visibleQuestions();
  const total = qs.length + 1; // + category
  const done = qs.filter(q => state.answers[q.id]).length + (state.category ? 1 : 0);
  $("progText").textContent = `${done} of ${total} answered`;
  $("progFill").style.width = (done / total * 100) + "%";
  $("seeBtn").disabled = done < total;
}

function score() {
  const qs = visibleQuestions();
  return PLATFORMS.map(p => {
    let max = 0, got = 0, blockers = 0;
    qs.forEach(q => {
      const w = q.w[p.id];
      const pts = POINTS[w] || 0;
      max += pts;
      if (state.answers[q.id] === "yes") got += pts;
      else if (w === "R") blockers++;
    });
    const pct = max ? Math.round(got / max * 100) : 0;
    let status;
    if (blockers === 0 && pct >= 85) status = ["Ready to apply", "ok"];
    else if (blockers <= 2 && pct >= 50) status = ["Almost there", "warn"];
    else status = ["Not yet", "bad"];
    return { ...p, pct, blockers, status };
  });
}

function todoList() {
  return visibleQuestions()
    .filter(q => state.answers[q.id] !== "yes")
    .map(q => ({
      q,
      blocks: PLATFORMS.filter(p => q.w[p.id] === "R").map(p => p.name),
      unsure: state.answers[q.id] === "unsure"
    }))
    .sort((a, b) => b.blocks.length - a.blocks.length);
}

function renderResults() {
  const s = score();
  const todo = todoList();
  const ready = s.filter(p => p.status[1] === "ok").map(p => p.name);
  const cat = CATEGORIES.find(c => c.id === state.category);

  $("resLead").textContent = ready.length
    ? `Good news: you look ready to apply on ${listJoin(ready)}. ${todo.length ? "Clear the list below to open up the rest." : ""}`
    : `Category: ${cat.label}. Here's where you stand on each platform. Work through the list below from the top; the first items unlock the most platforms.`;

  $("scores").innerHTML = s.map(p => `
    <div class="score">
      <div class="name">${p.name}</div>
      <div class="num">${p.pct}<small>/100</small></div>
      <div class="track"><div class="fill ${p.status[1]}" data-w="${p.pct}"></div></div>
      <span class="pill ${p.status[1]}">${p.status[0]}</span>
      <div class="sub">${p.blockers ? `${p.blockers} must-fix item${p.blockers > 1 ? "s" : ""}` : "No must-fix items"}</div>
    </div>`).join("");

  $("todoHead").hidden = false;
  $("todo").innerHTML = todo.length ? todo.map(t => `
    <li class="card">
      <p class="title">${t.q.todo}</p>
      <div class="tags">
        ${t.blocks.length ? `<span class="pill bad">Must-fix for ${listJoin(t.blocks)}</span>` : `<span class="pill warn">Improves your score</span>`}
        ${t.unsure ? `<span class="pill warn">You weren't sure: check this</span>` : ""}
      </div>
      <p class="fix">${t.q.fix}</p>
    </li>`).join("")
    : `<li class="card allgood">Nothing left on your list. You're ready to apply.</li>`;

  const waMsg = "Hi, I took the Marketplace Readiness Check on yaedigital.com and want a free audit";
  const wa = $("waBtn");
  if (SETTINGS.whatsappNumber) {
    wa.href = `https://wa.me/${SETTINGS.whatsappNumber.replace(/\D/g, "")}?text=${encodeURIComponent(waMsg)}`;
    wa.hidden = false;
  }
  $("ctaText").textContent = SETTINGS.agencyName + " will go through your scores with you and show the fastest route. The audit is free.";

  $("quiz").hidden = true;
  $("bar").hidden = true;
  $("results").hidden = false;
  applyWidths($("results"));
  window.scrollTo({ top: 0 });
}

function listJoin(arr) {
  if (arr.length < 2) return arr.join("");
  return arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1];
}

document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.type !== "radio") return;
  if (el.name === "category") {
    state.category = el.value;
    renderQuestions();
    return;
  }
  state.answers[el.name] = el.value;
  el.closest("fieldset").classList.add("done");
  updateProgress();
});

$("seeBtn").addEventListener("click", renderResults);
$("editBtn").addEventListener("click", () => {
  $("results").hidden = true;
  $("quiz").hidden = false;
  $("bar").hidden = false;
  window.scrollTo({ top: 0 });
});
$("printBtn").addEventListener("click", () => window.print());

/* Demo / test mode: add #demo, #demo-yes or #demo-no to the URL to fill sample answers. */
function demo(mode) {
  state.category = "food";
  const mixed = { gst: "yes", bank: "yes", brand: "unsure", barcode: "no", fssai: "yes", label: "yes",
    shelf: "yes", images: "no", content: "yes", master: "no", packaging: "yes", dispatch: "yes",
    qcsupply: "no", returns: "yes", margin: "unsure" };
  visibleQuestions().forEach(q => {
    state.answers[q.id] = mode === "yes" ? "yes" : mode === "no" ? "no" : (mixed[q.id] || "yes");
  });
  renderCategories();
  renderQuestions();
  renderResults();
}

renderCategories();
renderQuestions();
const m = location.hash.match(/^#demo(?:-(yes|no))?$/);
if (m) demo(m[1] || "mixed");
