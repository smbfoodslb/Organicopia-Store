/* Quantities without trailing zeros on documents (SMB, 8 Dec 2026). Run in the Odoo tab of the target database after
   setting window.__TARGET = location.host and window.__SMB_BASE = '<raw url of this commit>/_transfer/'.
   Creates (or rewrites) one extension view per template listed in qty/qty_plain.json; parents found by key. */
(async () => {
  if (location.host !== window.__TARGET) { throw new Error('wrong host'); }
  const kw = async (model, method, args, kwargs = {}) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs } }) }).then(r => r.json()); if (r.error) { throw new Error(model + '.' + method + ': ' + r.error.data.message); } return r.result; };
  const spec = await (await fetch(window.__SMB_BASE + 'odoo/qty/qty_plain.json')).json();
  const out = {};
  for (const key of Object.keys(spec.views)) {
    const parent = await kw('ir.ui.view', 'search', [[['key', '=', key], ['type', '=', 'qweb']]]);
    if (parent.length !== 1) { throw new Error(key + ': ' + parent.length + ' templates'); }
    const xs = spec.views[key].map(([expr, value, opts]) => '  <xpath expr="' + expr + '" position="attributes"><attribute name="t-field"/>' + (opts ? '<attribute name="t-esc"/><attribute name="t-options"/>' : '') + '<attribute name="t-out">' + spec.format.replace('VALUE', value) + '</attribute></xpath>');
    const arch = '<data>\n  <!-- Quantities on documents without trailing zeros ("1", "1.5", "0.125"), whatever the Product Unit precision (SMB, 8 Dec 2026). -->\n' + xs.join('\n') + '\n</data>';
    const name = 'smb.qty.plain.' + key, have = await kw('ir.ui.view', 'search', [[['name', '=', name]]]);
    if (have.length) { await kw('ir.ui.view', 'write', [have, { arch_db: arch }]); out[key] = have[0]; }
    else { out[key] = await kw('ir.ui.view', 'create', [{ name, type: 'qweb', inherit_id: parent[0], mode: 'extension', priority: 99, key: 'smb.' + name.replace(/\./g, '_'), arch_db: arch }]); }
  }
  return out;
})().then(o => { window.__QTY_OUT = o; }, e => { window.__QTY_OUT = { err: String(e.message || e) }; });
