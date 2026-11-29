// Patch (owner, 29 Nov 2026 evening): scrap entry blocked without stock, lot required for tracked products; the three
// "New …" manufacturing tiles lose the word "New". Run: await smbPatchB(RAW)
async function smbPatchB(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const out = {};
  const lm = (await kw('ir.model', 'search', [[['model', '=', 'x_scrap_batch_line']]]))[0];
  let f = (await kw('ir.model.fields', 'search', [[['model', '=', 'x_scrap_batch_line'], ['name', '=', 'x_lot_needed']]]))[0];
  if (!f) f = await kw('ir.model.fields', 'create', [{ model_id: lm, name: 'x_lot_needed', ttype: 'boolean', field_description: 'Lot needed', state: 'manual', store: false, readonly: true, depends: 'x_product_id', compute: await get('compute_scrap_line_lot_needed.py') }]);
  out.field = f;
  const act = (await kw('ir.actions.server', 'search', [[['name', '=', 'Scrap entry: scrap all']]]))[0];
  await kw('ir.actions.server', 'write', [[act], { code: await get('action_scrap_batch.py') }]); out.act = act;
  const v = (await kw('ir.ui.view', 'search', [[['name', '=', 'x_scrap_batch.form']]]))[0];
  await kw('ir.ui.view', 'write', [[v], { arch_db: (await get('view_scrap_batch_form.xml')).split('__SCRAP_ACT__').join(String(act)) }]); out.view = v;
  out.ren = [];
  for (const [a, b] of [['New MO · SMBF', 'MO · SMBF'], ['New MO · smbfoods', 'MO · smbfoods'], ['New MOs · several products', 'MOs · several products']]) {
    const ms = await kw('ir.ui.menu', 'search', [[['name', '=', a]]]); if (ms.length) { await kw('ir.ui.menu', 'write', [ms, { name: b }]); }
    const as = await kw('ir.actions.act_window', 'search', [[['name', '=', a]]]); if (as.length) { await kw('ir.actions.act_window', 'write', [as, { name: b }]); }
    out.ren.push([a, ms, as]);
  }
  return out;
}
