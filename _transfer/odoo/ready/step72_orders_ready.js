/* Orders marked Ready (SMB, 8 Dec 2026). Run in the Odoo tab of the target database after setting
   window.__TARGET = location.host and window.__SMB_BASE = 'https://raw.githubusercontent.com/smbfoodslb/Organicopia-Store/<commit>/_transfer/'.
   Creates field sale.order.x_ready_at, two server actions, two automations, five views; replaces the planner script
   (attachment /smb/delivery-planner.js, only when its checksum is the expected previous one) and bumps ?v= in its page view. */
(async () => {
  if (location.host !== window.__TARGET) { throw new Error('wrong host'); }
  const B = window.__SMB_BASE, PREV = '88a3b78bf97369a6ebc47c25a98d8a69f4366383';
  const kw = async (model, method, args, kwargs = {}) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs: Object.assign({}, kwargs, { context: { allowed_company_ids: [3, 1, 2] } }) } }) }).then(r => r.json()); if (r.error) { throw new Error(model + '.' + method + ': ' + r.error.data.message); } return r.result; };
  const get = async p => { const r = await fetch(B + p); if (!r.ok) { throw new Error('fetch ' + p); } return r.text(); };
  const out = {};
  const mid = async m => (await kw('ir.model', 'search', [[['model', '=', m]]]))[0];
  const fid = async (m, n) => (await kw('ir.model.fields', 'search', [[['model', '=', m], ['name', '=', n]]]))[0];
  const SO = await mid('sale.order'), SOL = await mid('sale.order.line');
  if (await fid('sale.order', 'x_ready_at')) { throw new Error('x_ready_at exists already'); }
  const att = await kw('ir.attachment', 'search_read', [[['url', '=', '/smb/delivery-planner.js']]], { fields: ['checksum'] });
  if (att.length !== 1 || att[0].checksum !== PREV) { throw new Error('planner attachment is not the expected version: ' + JSON.stringify(att)); }
  const shopG = (await kw('res.groups', 'search', [[['name', '=', 'Shop: Sales read-only']]]))[0];
  const saleG = (await kw('ir.model.data', 'search_read', [[['module', '=', 'sales_team'], ['name', '=', 'group_sale_salesman']]], { fields: ['res_id'] }))[0].res_id;
  out.field = await kw('ir.model.fields', 'create', [{ model_id: SO, name: 'x_ready_at', field_description: 'Ready', ttype: 'datetime', copied: false, state: 'manual' }]);
  const act = async (name, file, model) => kw('ir.actions.server', 'create', [{ name, model_id: model, state: 'code', code: await get(file), group_ids: [[6, 0, [shopG, saleG]]] }]);
  out.ready = await act('Order: Mark Ready', 'odoo/ready/action_mark_ready.py', SO);
  out.notready = await act('Order: Not ready', 'odoo/ready/action_mark_not_ready.py', SO);
  const auto = async (name, model, trigger, fields, file, domain) => { const a = await kw('base.automation', 'create', [Object.assign({ name, model_id: model, trigger, trigger_field_ids: [[6, 0, fields]] }, domain ? { filter_domain: domain } : {})]); const s = await kw('ir.actions.server', 'create', [{ name, model_id: model, state: 'code', code: await get(file), usage: 'base_automation', base_automation_id: a }]); return [a, s]; };
  out.autoLine = await auto('Order marked Ready: cleared when its products change', SOL, 'on_create_or_write', [await fid('sale.order.line', 'product_id'), await fid('sale.order.line', 'product_uom_qty')], 'odoo/ready/auto_ready_clear_line.py');
  out.autoState = await auto('Order marked Ready: cleared when no longer confirmed', SO, 'on_write', [await fid('sale.order', 'state')], 'odoo/ready/auto_ready_clear_state.py', "[('x_ready_at', '!=', False), ('state', '!=', 'sale')]");
  // 8 Dec 2026 (owner): no fixed record numbers - parent views are found by external id, the shop's own two by name
  const xmlid = async x => { const [m, n] = x.split('.'); const r = await kw('ir.model.data', 'search_read', [[['module', '=', m], ['name', '=', n], ['model', '=', 'ir.ui.view']]], { fields: ['res_id'] }); if (r.length !== 1) { throw new Error('view ' + x + ' not found'); } return r[0].res_id; };
  const byName = async n => { const r = await kw('ir.ui.view', 'search', [[['name', '=', n], ['model', '=', 'sale.order'], ['inherit_id', '=', false]]]); if (r.length !== 1) { throw new Error('view named ' + n + ': ' + r.length + ' found'); } return r[0]; };
  const view = async (name, inherit, file) => kw('ir.ui.view', 'create', [{ name, model: 'sale.order', inherit_id: inherit, mode: 'extension', priority: 100, arch_db: (await get(file)).replace(/__READY__/g, out.ready).replace(/__NOTREADY__/g, out.notready) }]);
  out.vShopList = await view('smb.shop.sale.order.list.ready', await byName('smb.shop.sale.order.list'), 'odoo/ready/view_shop_list_ready.xml');
  out.vShopForm = await view('smb.shop.sale.order.form.ready', await byName('smb.shop.sale.order.form'), 'odoo/ready/view_shop_form_ready.xml');
  out.vList = await view('sale.order.list.smb.ready', await xmlid('sale.sale_order_tree'), 'odoo/ready/view_order_list_ready.xml');
  out.vForm = await view('sale.order.form.smb.ready', await xmlid('sale.view_order_form'), 'odoo/ready/view_order_form_ready.xml');
  out.vSearch = await view('sale.order.search.smb.ready', await xmlid('sale.view_sales_order_filter'), 'odoo/ready/view_order_search_ready.xml');
  const js = await get('odoo/delivery/delivery-planner.js');
  await kw('ir.attachment', 'write', [[att[0].id], { datas: btoa(unescape(encodeURIComponent(js))) }]);
  out.planner = (await kw('ir.attachment', 'read', [[att[0].id], ['checksum', 'file_size']]))[0];
  const pv = await kw('ir.ui.view', 'search_read', [[['arch_db', 'ilike', 'delivery-planner.js?v=' + PREV.slice(0, 8)]]], { fields: ['arch_db'] });
  for (const v of pv) { await kw('ir.ui.view', 'write', [[v.id], { arch_db: v.arch_db.replace('?v=' + PREV.slice(0, 8), '?v=' + out.planner.checksum.slice(0, 8)) }]); }
  out.plannerViews = pv.map(v => v.id);
  window.__READY_OUT = out; return out;
})().then(o => { window.__READY_OUT = o; }, e => { window.__READY_OUT = { err: String(e.message || e) }; });
