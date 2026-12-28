
const CATALOG = JSON.parse(document.getElementById("smbData").textContent);
const packOf = p => Math.max(1, p.pack || 1);
const unitOf = p => (/^kg$/i.test(p.uom || "") ? "kg" : "piece");
const qtyLabel = (p, q) => unitOf(p) === "kg" ? `${q} kg` : `${q} piece${q > 1 ? "s" : ""}`;
const LINES = {}; Object.entries(CATALOG.cart || {}).forEach(([k, v]) => { LINES[k] = v.line });
const WHATSAPP = "96178879350";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "$" + n.toFixed(2);
const LAB_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7.5 15h9"/></svg>`;

// ---- data: sections -> categories -> items
const PRODUCTS = [], byNum = {};
CATALOG.sections.forEach(s => s.categories.forEach(c => c.items.forEach(p => { const q = {...p, cat: c.title, sectionKey: s.key, sectionLabel: s.label}; PRODUCTS.push(q); byNum[p.num] = q })));
const SECTIONS = CATALOG.sections.map(s => ({key: s.key, label: s.label}));
PRODUCTS.forEach(p => { if (p.desc && !/^\s*</.test(p.desc)) p.desc = "<p>" + esc(p.desc) + "</p>"; if (p.brand && p.name.toLowerCase().startsWith(p.brand.toLowerCase() + " ")) p.name = p.name.slice(p.brand.length + 1); const B = p.badges || []; if (!p.priced) p.price = null; p.status = B.includes("Not available") ? "hold" : (B.includes("Coming soon") || (p.oos && p.usa)) ? "soon" : p.oos ? "oos" : "active"; const CN = { "United States": "USA", "Türkiye": "Turkey", "United Kingdom": "UK" }; const cAliases = new Set(["USA", "US", "United States", "Turkey", "Türkiye", "UK", "United Kingdom"]); if (p.country) { const lbl = CN[p.country] || p.country; p.tags = (p.tags || []).filter(t => t !== p.country && t !== lbl && !cAliases.has(t)); if (!(lbl === "Lebanon" && B.includes("Made in Lebanon"))) p.tags.push(lbl) } const days = d => d ? (Date.now() - new Date(d + "T00:00:00").getTime()) / 864e5 : 1e9; p.is_new = p.status === "active" && days(p.pub) <= 60; p.back_in_stock = p.status === "active" && !p.is_new && days(p.restock) <= 30; p.holiday_item = (p.badges || []).includes("Holiday item") });

const LOCKED = () => !!(CATALOG && CATALOG.locked);
const LOCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const LOGIN = "/web/login?redirect=/";
const lockHtml = () => `<a class="lockprice" href="${LOGIN}">${LOCK_SVG}Log in to see prices</a>`;
const purchasable = p => p.status === "active" && p.price != null && p.price > 0;
// Case-only items are charged per case; the stepper shows pieces when case_show_pieces is set (same rules as before).
const unitPrice = p => p.price;
const displayQty = (p, q) => q;
const imgSrc = p => p.img || "/smb/placeholder.svg";
const imgSet = p => p.img && /image_512/.test(p.img) ? ` srcset="${p.img.replace("image_512", "image_256")} 256w, ${p.img} 512w" sizes="(max-width: 640px) 45vw, 250px"` : "";
const has = (p, b) => (p.badges || []).includes(b);
const isLab = p => has(p, "Lab tested");
const subText = p => p.sub || "";
// Made in Lebanon: the Organicopia products we make ourselves (ghee, clay toothpaste and the bakery shelf).
const isMade = p => has(p, "Made in Lebanon");
const hasDetails = p => !!(p.desc && p.desc.replace(/<[^>]+>/g, "").trim());
// 20 Dec 2026 (owner): "Made With Imported Ingredients" is on nearly every bakery card and pushed the tags onto two
// lines; it now shows in the product popup only (tagsHtml(p, true)).
const tagsHtml = (p, full) => (p.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join("")
  + (isLab(p) ? `<span class="tag lab">${LAB_ICON}Lab tested</span>` : "")
  + (isMade(p) ? `<span class="tag made">Made in Lebanon</span>` : "")
  + (full && has(p, "Imported ingredients") ? `<span class="tag">Made With Imported Ingredients</span>` : "");

let cart = {}; Object.entries(CATALOG.cart || {}).forEach(([k, v]) => { if (v.q > 0) cart[k] = v.q });
const saveCart = () => {};
// ---- Odoo cart (server is the source of truth; UI updates optimistically, reverts on refusal)
const rpc = (url, params) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", method: "call", params }) }).then(r => r.json()).then(j => { if (j.error) throw new Error(j.error.data && j.error.data.message || "Error"); return j.result });
// 29 Dec 2026: Odoo 20 answers /shop/cart/add with "notifications" (Odoo 19: "notification_info"); both are read.
const addAnswer = r => { const n = (r && r.notifications) || [], old = (r && r.notification_info) || {}, a = n.find(x => x.type === "item_added"), w = n.find(x => x.type === "warning");
  return { line: ((a ? a.data : old).lines || [])[0], warning: w ? w.data && w.data.warning_message : old.warning, quantity: r && r.quantity } };
// A page brought back with the Back button still holds the basket of before: it is read again from Odoo.
window.addEventListener("pageshow", e => { const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; if (e.persisted || (nav && nav.type === "back_forward")) location.reload() });
let syncChain = Promise.resolve();
function syncQty(num, q, prev) {
  const p = byNum[num];
  syncChain = syncChain.then(async () => {
    if (LINES[num] != null) { const r = await rpc("/shop/cart/update", { line_id: LINES[num], quantity: q }); if (q <= 0) { delete LINES[num]; return }
      if (r && r.warning) toast(r.warning); if (r && typeof r.quantity === "number" && r.quantity !== q) { if (r.quantity > 0) cart[num] = r.quantity; else { delete cart[num]; delete LINES[num] } renderCart(); updateCard(num) } return }
    if (q <= 0) return;
    // already in the basket but its line is not known: set the quantity by product, never add on top of it
    const known = prev > 0, r = known ? await rpc("/shop/cart/update", { line_id: false, product_id: num, quantity: q }) : await rpc("/shop/cart/add", { product_template_id: p.tid, product_id: num, quantity: q });
    const a = known ? { warning: r && r.warning, quantity: r && r.quantity } : addAnswer(r);
    if (a.line) LINES[num] = a.line.id;
    if (a.warning) toast(a.warning);
    // Odoo's own quantity is the one shown
    if (typeof a.quantity === "number" && a.quantity !== q && cart[num] === q) { if (a.quantity > 0) cart[num] = a.quantity; else { delete cart[num]; delete LINES[num] } renderCart(); updateCard(num) }
  }).catch(e => { toast("Could not update your order. Please try again."); console.error(e) });
  srvRefresh();
}
// 28 Nov 2026 (owner): the amounts shown for the order are Odoo's own. Odoo works VAT out on the whole order, so two
// units at 4.60 are 9.19 there while unit x quantity gives 9.20. After every change the basket page of Odoo is read
// once (line amounts and total) and shown; until it answers, and if it cannot be read, unit x quantity is shown.
let SRV = null, srvTimer = null;
const cartSig = () => JSON.stringify(Object.keys(cart).sort().map(k => [k, cart[k]]));
const srvOk = () => !!SRV && SRV.sig === cartSig();
const lineAmt = (p, q) => srvOk() && SRV.lines[p.num] != null ? SRV.lines[p.num] : unitPrice(p) * q;
function srvRefresh() {
  clearTimeout(srvTimer);
  srvTimer = setTimeout(() => { syncChain = syncChain.then(async () => {
    if (!Object.keys(cart).length) { SRV = null; return }
    const sig = cartSig(), h = await fetch("/shop/cart", { credentials: "same-origin" }).then(r => r.text());
    const d = new DOMParser().parseFromString(h, "text/html"), n = e => e ? parseFloat(e.textContent.replace(/[^\d.\-]/g, "")) : NaN;
    const rows = d.querySelectorAll(".o_cart_total table tr"), tr = d.querySelector('tr[name="o_order_total"]') || rows[rows.length - 1];
    const t = n(tr && tr.querySelector(".oe_currency_value")); if (isNaN(t)) return;
    const lines = {}; d.querySelectorAll(".o_cart_product[data-product-id]").forEach(el => { const v = el.querySelectorAll(".oe_currency_value"), a = n(v[v.length - 1]); if (!isNaN(a)) lines[el.getAttribute("data-product-id")] = a });
    if (sig !== cartSig()) return;
    SRV = { sig, total: t, lines }; renderCart(); Object.keys(cart).forEach(k => updateCard(+k));
  }).catch(() => {}) }, 250);
}

let section = SECTIONS[0]?.key || "", category = "", query = "";

function renderTabs() {
  $("tabs").innerHTML = SECTIONS.map(s => `<button type="button" class="tab ${s.key === section ? "active" : ""}" data-section="${esc(s.key)}" role="tab" aria-selected="${s.key === section}">${esc(s.label)}</button>`).join("");
  const cats = CATALOG.sections.find(s => s.key === section).categories.map(c => c.title);
  if (!cats.includes(category)) category = cats[0] || "";
  const row = $("chips"), keep = row.scrollLeft;
  row.innerHTML = cats.map(c => `<button type="button" class="chip ${c === category ? "active" : ""}" data-cat="${esc(c)}" role="tab" aria-selected="${c === category}">${esc(c)}</button>`).join("");
  row.scrollLeft = keep;
}
// Scroll the chip row (only the row, never the page) so the active chip is visible.
function revealChip() {
  const row = $("chips"), a = row.querySelector(".chip.active"); if (!a) return;
  const pad = 14, l = a.offsetLeft, r = l + a.offsetWidth;
  if (l < row.scrollLeft + pad) row.scrollTo({ left: Math.max(0, l - pad), behavior: "smooth" });
  else if (r > row.scrollLeft + row.clientWidth - pad) row.scrollTo({ left: r - row.clientWidth + pad, behavior: "smooth" });
}
function setHeaderVar() { const hd = document.querySelector("header"); if (hd) document.documentElement.style.setProperty("--hd", hd.offsetHeight + "px") }
function priceHtml(p) {
  if (p.status === "soon" || p.price == null || p.price <= 0) return `<div class="pending">Pricing to follow</div>`;
  return `<div><div class="price num">${money(p.price)}<small> / ${unitOf(p)}</small></div>${packOf(p) > 1 ? `<div class="case">Sold in packs of ${packOf(p)} &mdash; <b class="num">${money(p.price * packOf(p))}</b> per pack</div>` : ""}</div>`;
}
function controlHtml(p) {
  const q = cart[p.num] || 0;
  if (!q) return `<button type="button" class="addbtn" data-add="${p.num}" aria-label="Add ${esc(p.name)} to order">+</button>`;
  return `<span class="qty"><button type="button" data-dec="${p.num}" aria-label="Remove one">&minus;</button><span class="num">${displayQty(p, q)}</span><button type="button" data-inc="${p.num}" aria-label="Add one">+</button></span>`;
}
// ---- 20 Dec 2026 (owner): one card per product with a flavour / size choice.
// Variants of one product (same template, e.g. Sable in four flavours, cookies in two flavours and two sizes), or two
// products of one shelf with the same name that differ only by size (Ghee 250 g / 500 g), share ONE card. The card shows
// the chosen variant (photo, item number, price, basket controls are that variant's own) and a row of buttons per
// attribute. A variant that is really out of stock keeps its button, greyed. First shown: the variant already in the
// basket, else the owner's pick (FIRST_PICK), else the first one available.
const GROUPS = [], groupOf = {}, SEL = {};
const FIRST_PICK = [[/sable/i, /^double chocolate/i], [/cookie/i, /^double chocolate/i], [/petit four/i, /^vanilla chocolate/i]];
(function () {
  const byT = {}, byN = {};
  PRODUCTS.forEach(p => { const k = (p.sectionKey || "") + "|" + p.cat + "|" + p.tid; (byT[k] = byT[k] || []).push(p) });
  Object.values(byT).forEach(l => { if (l.length === 1) { const p = l[0], k = (p.sectionKey || "") + "|" + p.cat + "|" + (p.brand || "") + "|" + p.name; (byN[k] = byN[k] || []).push(p) } });
  const mk = (l, optsOf) => { if (l.length < 2) return; const o = l.map(optsOf); if (o.some(x => !x.length || x.some(y => !y[1])) || new Set(o.map(x => JSON.stringify(x))).size !== l.length) return;
    l.forEach((p, i) => { p.opts = o[i]; groupOf[p.num] = GROUPS.length }); GROUPS.push(l) };
  // 20 Dec 2026 (evening, owner): the Organicopia fruit snacks keep one card per flavour - combined, their shelf
  // ("Sweet Things" on the retail site, "Gummies, Chews & Treats" in the Organicopia line) looked empty.
  const SPLIT = p => /^(sweet things|gummies, chews & treats)$/i.test(p.cat) && /^(organicopia)?$/i.test(p.brand || "");
  Object.values(byT).forEach(l => { if (!l.some(SPLIT)) mk(l, p => p.attrs || []) });
  // 20 Dec 2026 (later, owner): separate products that are one item to the customer share a card too - the gingerbread
  // cookies (Boot, Boy, Girl, Tree: "Shape") and the gingerbread house kits (Medium, Large: "Size"). The value is the
  // part of the name after " - ", else the start of the subtitle ("Christmas Boot, about 9 x 7 cm" -> "Boot").
  // 20 Dec 2026 (evening, owner): also the two Selina Naturally fine-ground Celtic salts (1 lb / half lb, value from the
  // weight tag) and YumEarth licorice (refs 191 / 192, two flavours). A rule may carry its own value function. Only
  // products of one brand are merged (Sante Naturelle's Celtic salt stays on its own card).
  const saltSize = p => ({ "454 g": "1 lb (454 g)", "227 g": "\u00bd lb (227 g)" })[(p.tags || [])[0]] || (p.tags || [])[0] || "";
  const MERGE = [[/^gingerbread cookie\b/i, "Shape"], [/^gingerbread house kit\b/i, "Size"], [/^celtic (sea )?salt\b.*fine ground/i, "Size", saltSize], [/^organic licorice\b/i, "Flavor"]];
  const mval = p => { const m = p.name.split(/\s+[-\u2013]\s+/); return (m.length > 1 ? m[m.length - 1] : (p.sub || "").split(",")[0]).replace(/^Christmas\s+/i, "").trim() };
  MERGE.forEach(([re, label, fn]) => { const sh = {}; PRODUCTS.forEach(p => { if (groupOf[p.num] === undefined && re.test(p.name)) { const k = (p.sectionKey || "") + "|" + p.cat + "|" + (p.brand || ""); (sh[k] = sh[k] || []).push(p) } }); Object.values(sh).forEach(l => mk(l, p => [[label, (fn || mval)(p)]])) });
  Object.values(byN).forEach(l => mk(l.filter(p => groupOf[p.num] === undefined), p => [["Size", (p.tags || [])[0] || ""]]));
})();
const avail = p => p.status === "oos" || p.status === "hold" ? 2 : p.status === "soon" ? 1 : 0;
function pickOf(g) {
  const l = GROUPS[g]; if (SEL[g] && byNum[SEL[g]]) return byNum[SEL[g]];
  const inCart = l.find(p => cart[p.num]); if (inCart) return inCart;
  const rule = FIRST_PICK.find(r => r[0].test(l[0].name));
  const want = rule ? l.filter(p => p.opts.some(o => rule[1].test(o[1]))) : [];
  return [...(want.length ? want : l)].sort((a, b) => avail(a) - avail(b))[0];
}
function optsHtml(p) {
  const g = groupOf[p.num]; if (g === undefined) return "";
  const l = GROUPS[g];
  return `<div class="optbox">` + p.opts.map((o, i) => {
    const vals = []; l.forEach(x => { if (!vals.includes(x.opts[i][1])) vals.push(x.opts[i][1]) });
    if (vals.length < 2) return "";
    return `<div class="optrow"><span class="optlbl">${esc(o[0])}</span><div class="opts">` + vals.map(v => {
      const t = l.find(x => x.opts[i][1] === v && x.opts.every((y, j) => j === i || y[1] === p.opts[j][1])) || l.find(x => x.opts[i][1] === v);
      return `<button type="button" class="opt${v === o[1] ? " on" : ""}${avail(t) === 2 ? " off" : ""}" data-pick="${t.num}" aria-pressed="${v === o[1]}">${esc(v)}</button>`;
    }).join("") + `</div></div>`;
  }).join("") + `</div>`;
}
// the cards of one shelf: grouped variants collapse to the chosen one (or, while searching, to the first that matches)
function collapse(items) {
  const seen = new Set(), out = [];
  items.forEach(p => { const g = groupOf[p.num]; if (g === undefined) { out.push(p); return } if (seen.has(g)) return; seen.add(g); const s = pickOf(g); out.push(items.includes(s) ? s : p) });
  return out;
}
function cardHtml(p) {
  const q = cart[p.num] || 0;
  const tr = [];
  if (p.status === "oos") tr.push(`<span class="badge oos">Out of stock</span>`);
  else if (p.status === "soon") tr.push(`<span class="badge soon">Coming soon</span>`);
  else if (p.status === "hold") tr.push(`<span class="badge oos">Unavailable</span>`);
  if (p.is_new) tr.push(`<span class="badge new">New</span>`); else if (p.back_in_stock) tr.push(`<span class="badge back">Back in stock</span>`);
  if (p.holiday_item && p.status !== "oos" && p.status !== "hold") tr.push(`<span class="badge holiday">Holiday item</span>`);
  const hl = p.is_new ? " hl-new" : p.back_in_stock ? " hl-back" : (p.holiday_item && p.status !== "oos" && p.status !== "hold") ? " hl-holiday" : "";
  const bottom = LOCKED() ? lockHtml() : purchasable(p)
    ? `<div class="pricebox">${priceHtml(p)}${controlHtml(p)}</div>` + (q ? `<div class="qtyrow"><span class="hint">${qtyLabel(p, q)}</span><span class="amt num">${money(lineAmt(p, q))}</span></div>` : "")
    : `<div class="pricebox">${priceHtml(p)}</div><div class="unavail">${unavailText(p)}</div>`;
  return `<article class="card${hl}${(p.status === "oos" || p.status === "hold") ? " is-oos" : ""}"${groupOf[p.num] === undefined ? "" : ` data-gid="${groupOf[p.num]}"`} data-num="${p.num}">
    <div class="photo" data-view="${p.num}"><span class="ref">${esc(p.ref || "")}</span><div class="badges-tr">${tr.join("")}</div><img src="${imgSrc(p)}"${imgSet(p)} alt="${esc(p.name)}" loading="lazy" width="400" height="400" onerror="this.onerror=null;this.src='/smb/placeholder.svg'"></div>
    <div class="body">${p.brand ? `<div class="brandline">${esc(p.brand)}</div>` : ""}${hasDetails(p) ? `<h4><button type="button" class="namebtn" data-view="${p.num}">${esc(p.name)}</button></h4>` : `<h4>${esc(p.name)}</h4>`}<p class="sub">${esc(subText(p))}</p><div class="tags">${tagsHtml(p)}</div>${optsHtml(p)}${bottom}</div>
  </article>`;
}
const availRank = p => (p.status === "oos" || p.status === "hold") ? 2 : p.status === "soon" ? 1 : 0;
function renderCatalog() {
  renderTabs();
  const q = query.trim().toLowerCase();
  const all = !q;
  const match = p => (!q || `${p.brand || ""} ${p.name} ${p.sub || ""} ${(p.tags || []).join(" ")} ${p.ref || ""} ${p.cat}`.toLowerCase().includes(q));
  let html = "", any = false;
  CATALOG.sections.forEach(s => { if (all) { const n = s.categories.reduce((a, c) => a + c.items.length, 0); html += `<div class="section-band" id="sec-${esc(s.key)}" data-sec="${esc(s.key)}"><div><div class="kick">${s === CATALOG.sections[0] ? "Section 1" : "Section " + (CATALOG.sections.indexOf(s) + 1)}</div><h3>${esc(s.label)}</h3></div><span class="n">${n} products</span></div>` } s.categories.forEach(c => {
    const items = collapse(c.items.map(p => byNum[p.num]).filter(match)).sort((a, b) => availRank(a) - availRank(b));
    if (!items.length) return; any = true;
    html += `<div class="group" data-cat="${esc(c.title)}" data-sec="${esc(s.key)}" id="${groupId(s.key, c.title)}"><div class="group-head"><h3>${esc(c.title)}</h3><span>${q ? esc(s.label) + " &middot; " : ""}${esc(c.desc || "")}</span></div><div class="grid">${items.map(cardHtml).join("")}</div></div>`;
  }) });
  $("catalogGrid").innerHTML = any ? html : `<div class="empty">Nothing matches &ldquo;${esc(query)}&rdquo;. Try a brand, product or item number.</div>`;
}
function applyLock() {
  const locked = LOCKED();
  const oc = $("openCart");
  document.body.classList.toggle("is-locked", !!locked); { const na = $("newAcct"); if (na) na.hidden = !locked; }  /* 15 Nov 2026: "Open an account" button for visitors */
  if (oc && locked && !$("loginBtn")) { oc.hidden = true; oc.insertAdjacentHTML("beforebegin", `<a class="iconbtn cartbtn" id="loginBtn" href="${LOGIN}">${LOCK_SVG}<span>Log in<span class="lbl-long"> for prices</span></span></a>`) }
  const lo = $("logoutLi"); if (lo) lo.hidden = locked; const ac = $("accountLi"); if (ac) ac.hidden = locked;
  const who = $("who"); if (who) who.innerHTML = locked ? `<a href="#new-customer" data-newcust="">Open an account</a> &middot; <a href="${LOGIN}">Customer login</a>` : `${esc(CATALOG.user || "")} &middot; <a href="/my">My account</a>`;
}
const groupId = (sec, title) => "cat-" + (sec + "-" + title).toLowerCase().replace(/[^a-z0-9]+/g, "-");
function scrollToGroup(sec, title) { const el = document.getElementById(groupId(sec, title)); if (!el) return; spyMute = Date.now() + 1600; window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - stickyOffset()), behavior: "smooth" }) }
function stickyOffset() { const hd = document.querySelector("header"), tb = document.querySelector(".toolbar"); return (hd ? hd.offsetHeight : 73) + (tb ? tb.offsetHeight : 100) + 12 }
let spyMute = 0;
setHeaderVar(); addEventListener("resize", setHeaderVar); if (document.fonts) document.fonts.ready.then(setHeaderVar); addEventListener("load", setHeaderVar);
function toolbarBottom() { const tb = document.querySelector(".toolbar"); return tb ? tb.getBoundingClientRect().bottom : 170 }
function scrollToSection(key) { const el = document.getElementById("sec-" + key); if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY - stickyOffset(); window.scrollTo({ top: Math.max(0, y), behavior: "smooth" }) }
let spyLock = 0;
window.addEventListener("scroll", () => { if (spyLock) return; spyLock = requestAnimationFrame(() => { spyLock = 0;
  if (Date.now() < spyMute) return;
  const marks = [...document.querySelectorAll("#catalogGrid .section-band, #catalogGrid .group")]; if (!marks.length) return;
  const line = stickyOffset() + 40; let m = marks[0];
  marks.forEach(x => { if (x.getBoundingClientRect().top <= line) m = x });
  const g = m.classList.contains("group") ? m.dataset : { sec: m.dataset.sec, cat: (CATALOG.sections.find(s => s.key === m.dataset.sec)?.categories[0]?.title) || "" };
  if (g.sec !== section || g.cat !== category) { section = g.sec; category = g.cat; renderTabs(); revealChip() } }) }, { passive: true });
function updateCard(num) { const el = document.querySelector(`.card[data-num="${num}"]`) || (groupOf[num] === undefined ? null : document.querySelector(`.card[data-gid="${groupOf[num]}"]`)); if (el) el.outerHTML = cardHtml(byNum[+el.dataset.num] || byNum[num]); if (!$("productModal").hidden && modalNum === num) renderModalPrice() }
function setQty(num, q) { const prev = cart[num] || 0; const k = packOf(byNum[num]); q = Math.round(q / k) * k; if (q > 0 && q < k) q = k; if (q <= 0) delete cart[num]; else cart[num] = q; renderCart(); updateCard(num); syncQty(num, q, prev) }
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2000) }

function orderLabel(p) { return (p.brand ? p.brand + " " : "") + p.name + (subText(p) ? " (" + subText(p) + ")" : "") }
const LOCS = CATALOG.locations || []; let shipId = CATALOG.ship || 0;
const currentLocation = () => LOCS.find(l => l.id === shipId) || LOCS[0] || null;
function initLocations() { const row = $("locRow"), sel = $("locSel"); if (!row || !sel || LOCS.length < 2) return; sel.innerHTML = LOCS.map(l => `<option value="${l.id}"${l.id === shipId ? " selected" : ""}>${esc(l.name)} — ${esc(l.line)}</option>`).join(""); row.hidden = false;
  sel.addEventListener("change", () => { shipId = +sel.value; renderCart(); rpc("/shop/update_address", { partner_id: shipId, address_type: "delivery" }).then(() => rpc("/shop/update_address", { partner_id: shipId, address_type: "billing" })).catch(() => {}); }); }
// ---- back-in-stock requests (WhatsApp): the request goes to Odoo as a lead; an automation registers it on the product
const NOTIFY = new Set(CATALOG.notify || []);
const notifyHtml = (p, label) => NOTIFY.has(p.num) ? `<span class="notify-done">✓ We'll message you on WhatsApp when it's back</span>` : `<span>${label}</span> <button type="button" class="notify" data-notify="${p.num}">Notify me when it's back</button>`;
// 14 Nov 2026: the notify button on sold-out, "Coming soon" and "Not available" items alike (logged-in customers only; visitors see the text)
const unavailText = p => { const label = p.status === "oos" ? "Out of stock." : p.status === "soon" ? "Coming soon." : p.status === "hold" ? "Currently unavailable." : "Pricing to follow."; return (LOCKED() || !(p.status === "oos" || p.status === "soon" || p.status === "hold")) ? label : notifyHtml(p, label); };
function requestNotify(num) {
  const p = byNum[num]; if (!p || NOTIFY.has(num)) return;
  const fd = new FormData(); fd.append("csrf_token", CATALOG.csrf || ""); fd.append("contact_name", CATALOG.user || ""); fd.append("phone", CATALOG.phone || ""); fd.append("name", "Back in stock: " + (p.ref || "") + " " + p.name); fd.append("x_notify_product_id", String(num)); fd.append("x_notify_site", "wholesale");
  NOTIFY.add(num); updateCard(num);
  fetch("/website/form/crm.lead", { method: "POST", body: fd }).then(r => r.json()).then(j => { if (!j || !j.id) throw new Error("no id"); toast("Noted. We'll message you on WhatsApp when it's back in stock."); }).catch(() => { NOTIFY.delete(num); updateCard(num); toast("Sorry, that didn't go through. Please try again."); });
}
function renderCart() {
  const nums = Object.keys(cart).map(Number).filter(n => byNum[n] && purchasable(byNum[n]));
  let total = 0, count = 0;
  const rows = nums.map(n => { const p = byNum[n], q = cart[n], u = unitPrice(p); total += u * q; count += q;
    return `<div class="line"><img src="${imgSrc(p)}" alt=""><div><div class="nm">${esc(p.ref || "")} &middot; ${esc(orderLabel(p))}</div><div class="meta">${money(u)} per ${unitOf(p)}</div><span class="qty" style="margin-top:6px"><button type="button" data-dec="${n}" aria-label="Remove one">&minus;</button><span class="num">${displayQty(p, q)}</span><button type="button" data-inc="${n}" aria-label="Add one">+</button></span> <button type="button" class="rm" data-remove="${n}">Remove</button></div><div class="amt num">${money(lineAmt(p, q))}</div></div>` });
  $("cartItems").innerHTML = rows.length ? rows.join("") : `<p style="padding:28px 0;color:var(--muted)">Your order is empty. Tap + on any product to add it.</p>`;
  const shown = srvOk() ? SRV.total : total;
  $("count").textContent = count; $("cartTotal").textContent = money(shown); $("headTotal").textContent = money(shown);
  const lines = nums.map(n => { const p = byNum[n], q = cart[n]; return `${p.ref} — ${orderLabel(p)} × ${qtyLabel(p, q)} — ${money(unitPrice(p) * q)}` });
  const msg = `Hi SMB Foods, I'd like to order:\n\n${lines.join("\n")}\n\nTotal: ${money(total)} (incl. VAT)\n\nPlease confirm stock, pricing and delivery. Thank you!`;
  const a = $("checkout"); if (a) { a.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg); a.setAttribute("aria-disabled", nums.length ? "false" : "true") }  // 18 Nov 2026: the "Send on WhatsApp" button was removed from the page (orders sent that way never reached Odoo)
  const c = $("confirm"); if (c) c.classList.toggle("busy", !nums.length);
}

let modalNum = null;
function renderModalPrice() { const p = byNum[modalNum]; const q = cart[modalNum] || 0;
  $("modalPrice").innerHTML = optsHtml(p) + (LOCKED() ? lockHtml() : purchasable(p) ? priceHtml(p) + controlHtml(p) + (q ? `<div class="qtyrow" style="width:100%"><span class="hint">${money(lineAmt(p, q))} in your order</span></div>` : "") : `<div class="unavail" style="border:0;padding:0;margin:0">${unavailText(p)}</div>`) }
function openProduct(num) { const p = byNum[num]; modalNum = num;
  $("modalImg").src = imgSrc(p); $("modalImg").alt = p.name; renderGallery(p);
  $("modalCat").textContent = `${p.ref || ""} · ${p.brand || ""} · ${p.cat}`.replace(/^ · /, "");
  $("modalName").textContent = p.name; $("modalSub").textContent = subText(p);
  $("modalTags").innerHTML = tagsHtml(p, true);
  $("modalBadges").innerHTML = "";
  $("modalDesc").innerHTML = p.desc || ""; $("modalDesc").hidden = !hasDetails(p);
  $("modalIng").hidden = true;
  $("modalLab").hidden = !isLab(p);
  renderModalPrice(); $("productModal").hidden = false; $("closeModal").focus();
}
function closeModal() { $("productModal").hidden = true; modalNum = null }
function openCart() { renderCart(); $("cartOverlay").hidden = false; $("closeCart").focus() }
function closeCart() { $("cartOverlay").hidden = true }

// Vertical wheel over the category chips scrolls them sideways (mouse users had no way to reach the hidden chips).
document.querySelectorAll(".chips").forEach(el => el.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { e.preventDefault(); el.scrollLeft += e.deltaY } }, { passive: false }));
document.body.addEventListener("click", e => {
  const t = e.target.closest("[data-pick],[data-section],[data-cat],[data-add],[data-inc],[data-dec],[data-remove],[data-view],[data-copy],[data-newcust],[data-notify]");
  // 20 Dec 2026 (owner): a click on plain card text (name, description, tags, option labels) reached the shelf itself,
  // which carries data-cat like the category chips, and scrolled back to the top of the shelf. The shelf is ignored.
  if (t && t.classList.contains("group")) return;
  // 21 Dec 2026 (owner): the flavour / size buttons are also in the product popup; a pick there swaps the popup and the card behind it.
  if (t && t.dataset.pick && t.closest("#productModal")) { const n = +t.dataset.pick; SEL[groupOf[n]] = n; const c = document.querySelector(`.card[data-gid="${groupOf[n]}"]`); if (c) c.outerHTML = cardHtml(byNum[n]); openProduct(n); return }
  if (t && t.dataset.pick) { const n = +t.dataset.pick; SEL[groupOf[n]] = n; const el = t.closest(".card"); if (el) el.outerHTML = cardHtml(byNum[n]); return }
  if (t && t.dataset.notify) { requestNotify(+t.dataset.notify); return }
  if (!t) return;
  if (t.dataset.section) { section = t.dataset.section; category = ""; query = ""; $("search").value = ""; renderCatalog(); revealChip(); spyMute = Date.now() + 1600; scrollToSection(section); return }
  if (t.dataset.cat) { category = t.dataset.cat; renderTabs(); revealChip(); scrollToGroup(section, category); return }
  if (t.dataset.add) { const n = +t.dataset.add; setQty(n, packOf(byNum[n])); toast(`${byNum[n].name}: added${packOf(byNum[n]) > 1 ? " (pack of " + packOf(byNum[n]) + ")" : ""}`); return }
  if (t.dataset.inc) { const n = +t.dataset.inc; setQty(n, (cart[n] || 0) + packOf(byNum[n])); return }
  if (t.dataset.dec) { const n = +t.dataset.dec; setQty(n, (cart[n] || 0) - packOf(byNum[n])); return }
  if (t.dataset.remove) { setQty(+t.dataset.remove, 0); return }
  if (t.dataset.view) { openProduct(+t.dataset.view); return }
  if (t.hasAttribute("data-newcust")) { e.preventDefault(); openNewcust(); return }
  if (t.dataset.copy) { const v = t.dataset.copy; const done = () => { t.textContent = "Copied"; setTimeout(() => t.textContent = "Copy", 1500) };
    (navigator.clipboard?.writeText(v) || Promise.reject()).then(done).catch(() => { const r = document.createRange(); r.selectNodeContents(t.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }) }
});
$("search").addEventListener("input", e => { query = e.target.value; renderCatalog() });
$("searchJump").onclick = () => { $("catalog").scrollIntoView({behavior: "smooth"}); setTimeout(() => $("search").focus(), 400) };
$("openCart").onclick = openCart; $("confirm").addEventListener("click", e => { if (!Object.keys(cart).length) { e.preventDefault(); toast("Add a product to your order first.") } }); $("closeCart").onclick = closeCart;
$("cartOverlay").addEventListener("click", e => { if (e.target === $("cartOverlay")) closeCart() });
$("closeModal").onclick = closeModal;
$("productModal").addEventListener("click", e => { if (e.target === $("productModal")) closeModal() });
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModal(); closeCart(); closeNewcust() } });
if ($("checkout")) $("checkout").addEventListener("click", e => { if ($("checkout").getAttribute("aria-disabled") === "true") { e.preventDefault(); toast("Add a product to your order first.") } });

// ---- New customer form -> WhatsApp
function openNewcust() { $("newcustModal").hidden = false; $("ncName").focus() }
function closeNewcust() { $("newcustModal").hidden = true }
$("closeNewcust").onclick = closeNewcust;
$("newcustModal").addEventListener("click", e => { if (e.target === $("newcustModal")) closeNewcust() });
$("ncForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = $("ncForm"); f.querySelectorAll("input,select,textarea").forEach(x => x.classList.add("touched"));
  if (!f.checkValidity()) { $("ncErr").textContent = "Please fill in the required fields."; $("ncErr").hidden = false; f.querySelector(":invalid")?.focus(); return }
  $("ncErr").hidden = true;
  const v = id => $(id).value.trim();
  // 18 Nov 2026: the request is saved in Odoo only (a pending "Wholesale request" lead the team approves) - no WhatsApp step.
  // If the save fails the form stays open with a message, so a request is never lost silently.
  const fd = new FormData(); fd.append("csrf_token", CATALOG.csrf || ""); fd.append("name", "Wholesale account request"); fd.append("contact_name", v("ncName")); fd.append("partner_name", v("ncBiz")); fd.append("phone", v("ncPhone")); fd.append("email_from", v("ncEmail")); fd.append("x_req_type", v("ncType")); fd.append("x_req_location", v("ncLoc")); fd.append("x_req_vat", v("ncVat")); fd.append("description", v("ncAbout"));
  const btn = $("ncSubmit"); btn.disabled = true;
  fetch("/website/form/crm.lead", { method: "POST", body: fd }).then(r => r.json()).then(j => { if (!j || !j.id) throw new Error("no id"); f.reset(); f.querySelectorAll(".touched").forEach(x => x.classList.remove("touched")); closeNewcust(); toast("Request sent. Our wholesale team will contact you shortly.") })
    .catch(() => { $("ncErr").textContent = "Sorry, your request did not go through. Please try again, or call us on +961 78 879 350."; $("ncErr").hidden = false })
    .then(() => { btn.disabled = false });
});
if (location.hash === "#new-customer") setTimeout(openNewcust, 300);
// built-in /shop/<product> pages redirect here as /wholesale#p<template id>: scroll to that product and open it
(function () { const m = /^#p(\d+)$/.exec(location.hash); if (!m) return;
  const p = PRODUCTS.find(x => String(x.tid) === m[1]); if (!p) return;
  const el = document.querySelector(`.card[data-num="${p.num}"]`); if (el) el.scrollIntoView({block: "center"});
  openProduct(p.num); try { history.replaceState(null, "", location.pathname + location.search) } catch (e) {}
})();

// ---- hero stats
(function stats() {
  $("statProducts").textContent = PRODUCTS.length;
  $("statBrands").textContent = new Set(PRODUCTS.map(p => p.brand).filter(Boolean)).size;
  $("statOwn").textContent = PRODUCTS.filter(p => p.brand === "Organicopia").length;
  $("statMade").textContent = PRODUCTS.filter(isMade).length;
})();
applyLock(); initLocations(); renderCatalog(); renderCart(); srvRefresh();
// 29 Nov 2026 (owner): "Back to top" on the long catalogue - shown after about one and a half screens of scrolling
(function () {
  const b = document.createElement("button"); b.type = "button"; b.className = "totop"; b.setAttribute("aria-label", "Back to top"); b.title = "Back to top";
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  document.body.appendChild(b);
  const on = () => b.classList.toggle("show", window.scrollY > window.innerHeight * 1.5);
  window.addEventListener("scroll", on, { passive: true }); on();
  b.addEventListener("click", () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
})();

// ---- Product popup: extra photos + nutrition facts (thumbnail row under the photo) ----
function renderGallery(p) {
  const box = $("modalThumbs"); if (!box) return;
  const ph = $("modalImg").closest(".photo"); ph.classList.remove("is-nut");
  const main = p.img ? p.img.replace("image_512", "image_1024") : imgSrc(p);
  const list = [{ big: main, small: p.img ? p.img.replace("image_512", "image_128") : imgSrc(p) }]
    .concat((p.imgs || []).map(i => ({ big: `/web/image/product.image/${i}/image_1024`, small: `/web/image/product.image/${i}/image_128` })));
  if (p.nut) list.push({ big: `/web/image/product.product/${p.num}/x_nutrition_image`, small: `/web/image/product.product/${p.num}/x_nutrition_image/128x128`, nut: true });
  $("modalImg").src = main;
  if (list.length < 2) { box.hidden = true; box.innerHTML = ""; return }
  box.innerHTML = list.map((t, k) => `<button type="button" class="${k ? "" : "on"}${t.nut ? " nf" : ""}" data-big="${t.big}"${t.nut ? ' data-nut="1"' : ""} aria-label="${t.nut ? "Nutrition facts" : "Photo " + (k + 1)}"><img src="${t.small}" alt="" loading="lazy">${t.nut ? "<span>Nutrition facts</span>" : ""}</button>`).join("");
  box.hidden = false;
}
document.addEventListener("click", e => {
  const b = e.target.closest("#modalThumbs button");
  if (b) { $("modalThumbs").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); $("modalImg").src = b.dataset.big; $("modalImg").closest(".photo").classList.toggle("is-nut", !!b.dataset.nut); return }
  if (e.target.id === "modalImg" && e.target.closest(".photo.is-nut")) window.open(e.target.src, "_blank", "noopener");
});
