/* "Delivered" on the sales lists and the sales order (SMB, 8 Dec 2026). Run in the Odoo tab of the target database after
   setting window.__TARGET = location.host and window.__SMB_BASE = '<raw url of this commit>/_transfer/'.
   Two extension views, priority 105: after the Ready views (100, they add x_ready_at) and before the widths views (110).
   Shows Odoo's own sale.order.effective_date (when the first delivery was validated); no new field, no fixed record numbers. */
(async () => {
  if (location.host !== window.__TARGET) { throw new Error('wrong host'); }
  const B = window.__SMB_BASE;
  const kw = async (model, method, args, kwargs = {}) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs } }) }).then(r => r.json()); if (r.error) { throw new Error(model + '.' + method + ': ' + r.error.data.message); } return r.result; };
  const get = async p => { const r = await fetch(B + p); if (!r.ok) { throw new Error('fetch ' + p); } return r.text(); };
  const xmlid = async x => { const [m, n] = x.split('.'); const r = await kw('ir.model.data', 'search_read', [[['module', '=', m], ['name', '=', n], ['model', '=', 'ir.ui.view']]], { fields: ['res_id'] }); if (r.length !== 1) { throw new Error('view ' + x + ' not found'); } return r[0].res_id; };
  const view = async (name, type, inherit, file) => { if ((await kw('ir.ui.view', 'search', [[['name', '=', name]]])).length) { throw new Error(name + ' exists already'); } return kw('ir.ui.view', 'create', [{ name, model: 'sale.order', type, inherit_id: await xmlid(inherit), mode: 'extension', priority: 105, arch: await get(file) }]); };
  return {
    list: await view('sale.order.list.smb.delivered', 'list', 'sale.sale_order_tree', 'odoo/delivered/view_order_list_delivered.xml'),
    form: await view('sale.order.form.smb.delivered', 'form', 'sale.view_order_form', 'odoo/delivered/view_order_form_delivered.xml'),
  };
})().then(o => { window.__DELIVERED_OUT = o; }, e => { window.__DELIVERED_OUT = { err: String(e.message || e) }; });
