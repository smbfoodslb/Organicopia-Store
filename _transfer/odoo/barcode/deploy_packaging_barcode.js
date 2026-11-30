// Barcode shown on documents = the barcode of the packaging the line is in (product.uom for the product and unit, e.g.
// "Box of 10"), otherwise the product's own barcode (SMB, 30 Nov 2026). Sales order lines and invoice lines (the two
// Studio "related product_id.barcode" fields become computed), delivery slip (views named "stock.report_delivery_document
// -- add Barcode column…" and "stock.stock_report_delivery_has_serial_move_line -- add Barcode cell…") and the picking
// sheet ("PUW PICK-666…"). await smbDeployPkgBarcode() on an Odoo page. Idempotent.
async function smbDeployPkgBarcode() {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const out = {};
  const mk = f => '# Barcode shown on the line (SMB, 30 Nov 2026): the barcode of the packaging the line is sold in (product.uom for this\n# product and unit, e.g. "Box of 10"), otherwise the product\'s own barcode.\nfor line in self:\n    pk = line.product_id.sudo().product_uom_ids.filtered(lambda u: u.uom_id == line.product_uom_id)[:1]\n    line[\'' + f + '\'] = pk.barcode or line.product_id.barcode or False';
  for (const model of ['sale.order.line', 'account.move.line']) {
    const f = (await kw('ir.model.fields', 'search_read', [[['model', '=', model], ['name', '=like', 'x_studio_related_field_%'], '|', ['related', '=', 'product_id.barcode'], ['compute', 'ilike', 'product_uom_ids']]], { fields: ['name'] }))[0];
    await kw('ir.model.fields', 'write', [[f.id], { related: false, depends: 'product_id,product_uom_id', compute: mk(f.name), readonly: true }]);
    out[model] = f.id;
  }
  const BC = (rec, uom) => "([u.barcode for u in " + rec + ".product_id.product_uom_ids if u.uom_id == " + rec + "." + uom + " and u.barcode] or [" + rec + ".product_id.barcode or ''])[0]";
  const patch = async (dom, pairs) => {
    const v = (await kw('ir.ui.view', 'search_read', [dom], { fields: ['arch_db'] }))[0];
    let a = v.arch_db, n = 0;
    for (const [x, y] of pairs) { if (a.includes(x)) { a = a.split(x).join(y); n++; } }
    if (n) await kw('ir.ui.view', 'write', [[v.id], { arch: a }]);
    return v.id + (n ? ' patched' : ' already');
  };
  // stock moves are kept in the product's own unit; the packaging the line was sold in is packaging_uom_id
  const fix = (rec, old) => [[old, 't-out="' + BC(rec, 'packaging_uom_id') + '"'], [BC(rec, 'product_uom'), BC(rec, 'packaging_uom_id')], [BC(rec, 'product_uom_id'), BC(rec, 'packaging_uom_id')]];
  out.slip = await patch([['name', '=like', 'stock.report_delivery_document -- add Barcode column%']], fix('move', 't-out="move.product_id.barcode or \'\'"'));
  out.slipLine = await patch([['name', '=like', 'stock.stock_report_delivery_has_serial_move_line -- add Barcode cell%']], fix('move_line', 't-out="move_line.product_id.barcode or \'\'"'));
  out.pick = await patch([['name', '=like', 'PUW PICK-666%']], fix('move', 't-out="move.product_id.barcode"'));
  return out;
}
