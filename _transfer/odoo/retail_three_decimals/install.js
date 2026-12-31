// Retail prices to 3 decimals (owner, 31 Dec 2026): the order total becomes the sum of the VAT-included prices shown.
// price before VAT = (price shown, incl. 11% VAT) / 1.11 to 3 decimals. The price shown never changes. Needs helper T (JSON-RPC call).
window.retail3 = async function (o) {
  if (location.host !== o.host) throw 'host ' + location.host;
  const C = { context: { allowed_company_ids: [1, 3] } }, r2 = x => Math.round((x + 1e-9) * 100) / 100, r3 = x => Math.round((x + 1e-9) * 1000) / 1000;
  const read = () => T('product.pricelist.item', 'search_read', [[['pricelist_id', '=', 27], ['compute_price', '=', 'fixed']]], { fields: ['product_tmpl_id', 'product_id', 'fixed_price', 'min_quantity', 'x_margin_accepted', 'x_accepted_price', 'x_review_status', 'display_name'], ...C });
  const its = await read(), plan = [], skipped = [];
  // what Odoo charges for k pieces: (before VAT, rounded) + (VAT, rounded). good(): how many quantities come to exactly k x the price shown
  const ok = (n, k, S) => r2(r2(n * k) + r2(n * k * 0.11)) === r2(S * k);
  const good = (n, q, S) => { let g = 0; for (let k = q; k < q + 12; k++) if (ok(n, k, S)) g++; return g; };
  const best = (old, q, S) => { const base = r3(S / 1.11); let w = null; for (let d = -6; d <= 6; d++) { const n = r3(base + d / 1000); if (n <= 0 || r2(n * 1.11) !== S || (q === 1 && !ok(n, q, S))) continue; const g = good(n, q, S), e = Math.abs(n * 1.11 - S); if (!w || g > w.g || (g === w.g && e < w.e - 1e-9)) w = { n, g, e }; } return w && ((q === 1 && !ok(old, q, S)) || w.g > good(old, q, S)) ? w.n : old; };
  for (const i of its) { const line = r3(i.fixed_price), S = r2(line * 1.11), q = Math.max(1, i.min_quantity || 1), n = best(line, q, S); if (n === line) { if (!ok(line, q, S)) skipped.push(i.display_name); continue; } plan.push({ id: i.id, name: i.display_name.replace(/^\$\s*[\d.,]+ - /, ''), q: i.min_quantity, old: i.fixed_price, nw: n, shown: S, before: good(line, q, S), after: good(n, q, S), acc: i.x_margin_accepted, st: i.x_review_status, t: i.product_tmpl_id && i.product_tmpl_id[0] }); }
  const out = { plan, skipped }; if (!o.write) return out;
  // one run only: the browser tool can run a script twice, and a second pass would not know which lines were "Accepted"
  const KEY = 'retail3.' + location.host; if (localStorage.getItem(KEY)) throw 'already started: ' + KEY;
  localStorage.setItem(KEY, JSON.stringify(out));
  const by = {}; plan.forEach(p => (by[p.nw] = by[p.nw] || []).push(p.id));
  for (const [v, ids] of Object.entries(by)) await T('product.pricelist.item', 'write', [ids, { fixed_price: +v }], C);
  const lost = plan.filter(p => p.acc).map(p => p.id); // Price review takes the "Accepted" tick off when a price changes: put it back
  if (lost.length) await T('product.pricelist.item', 'write', [lost, { x_margin_accepted: true }], C);
  const now = Object.fromEntries((await read()).map(i => [i.id, i])), tm = Object.fromEntries((await T('product.template', 'read', [[...new Set(plan.map(p => p.t).filter(Boolean))], ['list_price']], C)).map(t => [t.id, t.list_price]));
  out.check = { wrong: plan.filter(p => Math.abs(now[p.id].fixed_price - p.nw) > 1e-6).length, tickLost: plan.filter(p => p.acc && !now[p.id].x_margin_accepted).map(p => p.name), status: plan.filter(p => p.st !== now[p.id].x_review_status).map(p => [p.name, p.st, now[p.id].x_review_status]), accepted: lost.length, salesPriceSame: plan.filter(p => p.t && Math.abs(tm[p.t] - p.nw) < 1e-6).length };
  return out;
};
// Odoo rounds a delivery fee to 2 decimals when it adds it to an order (2.70 + VAT = 2.997), so the third decimal is set on the order line.
window.retail3delivery = async function (o) {
  if (location.host !== o.host) throw 'host ' + location.host;
  const code = `# SMB, 31 Dec 2026 (owner): the delivery fee on a retail order gets its third decimal, so that the order total is exactly the
# sum of the prices shown (3.00 = 2.703 before VAT, 5.00 = 4.504). Only an untouched standard fee; a fee typed by hand stays.
for l in records:
    if l.is_delivery and l.order_id.pricelist_id.id == 27 and l.order_id.state in ('draft', 'sent'):
        fee = {270: 2.703, 450: 4.504}.get(int(round(l.price_unit * 100))) if abs(l.price_unit * 100 - round(l.price_unit * 100)) < 0.0001 else None
        if fee:
            l.write({'price_unit': fee})
`, name = 'Retail delivery fee: third decimal';
  if (await T('base.automation', 'search_count', [[['name', '=', name]]])) throw 'already there';
  const mid = (await T('ir.model', 'search', [[['model', '=', 'sale.order.line']]]))[0], one = x => Array.isArray(x) ? x[0] : x;
  const fid = await T('ir.model.fields', 'search', [[['model', '=', 'sale.order.line'], ['name', 'in', ['price_unit', 'is_delivery']]]]);
  const au = one(await T('base.automation', 'create', [[{ name, model_id: mid, trigger: 'on_create_or_write', trigger_field_ids: [[6, 0, fid]], filter_domain: "[('is_delivery', '=', True)]", active: true }]]));
  const ac = one(await T('ir.actions.server', 'create', [[{ name, model_id: mid, state: 'code', code, usage: 'base_automation', base_automation_id: au }]]));
  return { au, ac };
};
// From now on: every new or changed RETAIL LB price gets its third decimal when it is saved (price_third_decimal.py).
window.retail3auto = async function (o) {
  if (location.host !== o.host) throw 'host ' + location.host;
  const code = "# SMB, 31 Dec 2026 (owner): a RETAIL LB price gets the third decimal that makes an order come to exactly the prices shown\n# (3.15 -> 3.153 = 3.50 with VAT). The price customers see never changes. Also after \"Target %\", which fills two decimals.\nVAT = 0.11\nfor r in records:\n    if r.pricelist_id.id != 27 or r.compute_price != 'fixed' or r.fixed_price <= 0:\n        continue\n    typed = r.fixed_price\n    old = int(typed * 1000 + 0.500001) / 1000.0\n    shown = int(old * (1 + VAT) * 100 + 0.500001) / 100.0\n    first = max(1, int(r.min_quantity or 1))\n    cost, mini = r.x_cost_used or 0.0, r.pricelist_id.x_min_margin or 0.0\n    enough = cost and mini and (old - cost) / old >= mini - 0.0005\n    base = int(shown / (1 + VAT) * 1000 + 0.500001) / 1000.0\n    best, old_good, old_one = None, 0, False\n    for d in range(-7, 7):\n        n = old if d == -7 else round(base + d / 1000.0, 3)\n        if n <= 0 or int(n * (1 + VAT) * 100 + 0.500001) != int(shown * 100 + 0.500001):\n            continue\n        good, one = 0, False\n        for k in range(first, first + 12):\n            total = int(n * k * 100 + 0.500001) + int(n * k * VAT * 100 + 0.500001)\n            if total == int(shown * k * 100 + 0.500001):\n                good += 1\n                one = one or k == first\n        if d == -7:\n            old_good, old_one = good, one\n            continue\n        if first == 1 and not one:\n            continue\n        if enough and (n - cost) / n < mini - 0.0005:\n            continue  # never push a price that reaches the minimum margin just under it\n        off = abs(n * (1 + VAT) - shown)\n        if best is None or good > best[1] or (good == best[1] and off < best[2] - 0.000000001):\n            best = (n, good, off)\n    if best and best[0] != old and ((first == 1 and not old_one) or best[1] > old_good):\n        vals = {'fixed_price': best[0]}\n        # \"Accepted\" in Price review stays when it was given for this very price (not when the price itself was changed)\n        if r.x_margin_accepted and (not r.x_accepted_price or abs(r.x_accepted_price - typed) < 0.00005):\n            vals['x_accepted_price'] = best[0]\n        r.write(vals)\n        # the product's own Sales Price follows RETAIL LB; when it was already set to the price as typed, bring it along\n        t = r.product_tmpl_id or r.product_id.product_tmpl_id\n        if first == 1 and t and abs(t.list_price - typed) < 0.00005:\n            t.write({'list_price': best[0]})\n", name = 'Retail price: third decimal';
  if (await T('base.automation', 'search_count', [[['name', '=', name]]])) throw 'already there';
  const one = x => Array.isArray(x) ? x[0] : x, mid = one(await T('ir.model', 'search', [[['model', '=', 'product.pricelist.item']]]));
  const fid = await T('ir.model.fields', 'search', [[['model', '=', 'product.pricelist.item'], ['name', 'in', ['fixed_price', 'min_quantity', 'compute_price']]]]);
  const au = one(await T('base.automation', 'create', [[{ name, model_id: mid, trigger: 'on_create_or_write', trigger_field_ids: [[6, 0, fid]], filter_domain: "[('pricelist_id', '=', 27), ('compute_price', '=', 'fixed')]", active: true }]]));
  const ac = one(await T('ir.actions.server', 'create', [[{ name, model_id: mid, state: 'code', code, usage: 'base_automation', base_automation_id: au }]]));
  return { au, ac };
};
