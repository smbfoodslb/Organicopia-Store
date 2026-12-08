/* List column widths (SMB, 8 Dec 2026): sales, purchase, invoice and bill lists gave the date columns far more room than
   they need and cut names, companies and statuses. One extension view per list (priority 110) sets a fixed width on the
   date / status / salesperson / activity columns, so the name and company columns take the room that is left.
   Run in the Odoo tab after setting window.__TARGET and window.__SMB_BASE. Creates the views, or rewrites them when they exist. */
(async () => {
  if (location.host !== window.__TARGET) { throw new Error('wrong host'); }
  const kw = async (model, method, args, kwargs = {}) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs: Object.assign({}, kwargs, { context: { allowed_company_ids: [3, 1, 2] } }) } }) }).then(r => r.json()); if (r.error) { throw new Error(model + '.' + method + ': ' + r.error.data.message); } return r.result; };
  const spec = await fetch(window.__SMB_BASE + 'odoo/widths/widths.json').then(r => r.json()), out = {};
  for (const s of spec) {
    const [mod, nm] = s.xmlid.split('.');
    const inh = (await kw('ir.model.data', 'search_read', [[['module', '=', mod], ['name', '=', nm], ['model', '=', 'ir.ui.view']]], { fields: ['res_id'] }))[0].res_id;
    const arch = '<data>\n' + Object.entries(s.widths).map(([f, w]) => `  <xpath expr="${/\[(\d+)\]$/.test(f) ? "(//field[@name='" + f.replace(/\[\d+\]$/, '') + "'])[" + f.match(/\[(\d+)\]$/)[1] + ']' : "//field[@name='" + f + "']"}" position="attributes"><attribute name="width">${w}</attribute></xpath>`).join('\n') + '\n</data>';
    const ex = await kw('ir.ui.view', 'search', [[['name', '=', s.name], ['inherit_id', '=', inh]]]);
    if (ex.length) { await kw('ir.ui.view', 'write', [ex, { arch_db: arch }]); out[s.name] = [ex[0], inh, 'updated']; }
    else { out[s.name] = [await kw('ir.ui.view', 'create', [{ name: s.name, model: s.model, inherit_id: inh, mode: 'extension', priority: 110, arch_db: arch }]), inh, 'created']; }
  }
  return out;
})().then(o => { window.__WIDTHS_OUT = o; }, e => { window.__WIDTHS_OUT = { err: String(e.message || e) }; });
