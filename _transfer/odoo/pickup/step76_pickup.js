/* Pick-up orders on the shop tablet (SMB, 9 Dec 2026): "Mark Ready" tells the customer by WhatsApp, "Picked up" asks
   about the payment and validates the delivery. Run in the Odoo tab of the target database after setting
   window.__TARGET = location.host and window.__SMB_BASE = '<raw url of this commit>/_transfer/'. Safe to run again.
   Records are found by name; nothing is created twice. The WhatsApp template itself is NOT made here. */
(async () => {
  if (location.host !== window.__TARGET) { throw new Error('wrong host'); }
  const kw = async (model, method, args, kwargs = {}) => { const r = await fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model, method, args, kwargs } }) }).then(r => r.json()); if (r.error) { throw new Error(model + '.' + method + ': ' + r.error.data.message); } return r.result; };
  const get = async p => { const r = await fetch(window.__SMB_BASE + 'odoo/' + p); if (!r.ok) { throw new Error('fetch ' + p); } return r.text(); };
  const one = async (model, dom, fields) => { const r = await kw(model, 'search_read', [dom], { fields }); if (r.length !== 1) { throw new Error(model + ' ' + JSON.stringify(dom) + ': ' + r.length); } return r[0]; };
  const mid = async m => (await kw('ir.model', 'search', [[['model', '=', m]]]))[0];
  const fid = async (m, n) => (await kw('ir.model.fields', 'search', [[['model', '=', m], ['name', '=', n]]]))[0];
  const mkField = async (model, vals) => { let id = await fid(model, vals.name); if (!id) { id = await kw('ir.model.fields', 'create', [Object.assign({ model_id: await mid(model), state: 'manual' }, vals)]); } return id; };
  const sel = list => list.map(([value, name], i) => [0, 0, { value, name, sequence: i + 1 }]);
  const out = {};
  const SO = await mid('sale.order');
  out.told = await mkField('sale.order', { name: 'x_pickup_told', field_description: 'Pickup message sent', ttype: 'datetime', copied: false });
  // the hand-over question
  let M = await mid('x_pickup_done');
  if (!M) { M = await kw('ir.model', 'create', [{ model: 'x_pickup_done', name: 'Pick-up hand-over', state: 'manual', order: 'id desc', field_id: [[0, 0, { name: 'x_name', ttype: 'char', field_description: 'Name', state: 'manual' }]] }]); }
  out.model = M;
  await mkField('x_pickup_done', { name: 'x_order_id', ttype: 'many2one', relation: 'sale.order', field_description: 'Order', on_delete: 'cascade' });
  await mkField('x_pickup_done', { name: 'x_customer', ttype: 'char', field_description: 'Customer' });
  await mkField('x_pickup_done', { name: 'x_due', ttype: 'float', field_description: 'To pay' });
  await mkField('x_pickup_done', { name: 'x_amount', ttype: 'float', field_description: 'Amount received' });
  await mkField('x_pickup_done', { name: 'x_note', ttype: 'char', field_description: 'Note' });
  await mkField('x_pickup_done', { name: 'x_paid', ttype: 'selection', field_description: 'Did the customer pay?', selection_ids: sel([['cash', 'Yes, in cash'], ['whish', 'Yes, by Whish'], ['before', 'Already paid / on account'], ['no', 'No, not paid']]) });
  await mkField('x_pickup_done', { name: 'x_who', ttype: 'selection', field_description: 'Who received the money?', selection_ids: sel([['owner', 'Mustafa'], ['5', 'Melissa'], ['7', 'Serge'], ['6', 'Nabila']]) });
  await mkField('x_pickup_done', { name: 'x_state', ttype: 'selection', field_description: 'Status', selection_ids: sel([['draft', 'Draft'], ['done', 'Done']]) });
  const ready = await one('ir.actions.server', [['name', '=', 'Order: Mark Ready']], ['group_ids']);
  for (const g of ready.group_ids) { if (!(await kw('ir.model.access', 'search', [[['model_id', '=', M], ['group_id', '=', g]]])).length) { await kw('ir.model.access', 'create', [{ name: 'x_pickup_done_' + g, model_id: M, group_id: g, perm_read: true, perm_write: true, perm_create: true, perm_unlink: false }]); } }
  // staff ledger: Nabila in "Who", and cash received by the owner in the shop
  const whoF = await fid('x_staff_entry', 'x_who');
  const nab = await one('hr.employee.public', [['name', '=like', 'Nabila%']], ['name']);
  if (!(await kw('ir.model.fields.selection', 'search', [[['field_id', '=', whoF], ['value', '=', String(nab.id)]]])).length) { await kw('ir.model.fields.selection', 'create', [{ field_id: whoF, value: String(nab.id), name: nab.name, sequence: 30 }]); }
  out.nabila = nab.id;
  if (nab.id !== 6) { throw new Error('Nabila is employee ' + nab.id + ', the code expects 6'); }
  const tidy = await one('ir.actions.server', [['code', '=like', '# Staff ledger: tidy a new entry%']], ['name']);
  await kw('ir.actions.server', 'write', [[tidy.id], { code: await get('staff/auto_entry_create.py') }]); out.tidy = tidy.id;
  // actions
  await kw('ir.actions.server', 'write', [[ready.id], { code: await get('ready/action_mark_ready.py') }]); out.ready = ready.id;
  const act = async (name, model, file) => { const have = await kw('ir.actions.server', 'search', [[['name', '=', name]]]); const code = await get(file); if (have.length) { await kw('ir.actions.server', 'write', [have, { code }]); return have[0]; } return kw('ir.actions.server', 'create', [{ name, model_id: model, state: 'code', code, group_ids: [[6, 0, ready.group_ids]] }]); };
  out.picked = await act('Order: Picked up', SO, 'pickup/action_order_picked_up.py');
  out.done = await act('Pick-up: yes, picked up', M, 'pickup/action_pickup_done.py');
  // views
  const view = async (name, vals, file, swap) => { let arch = await get(file); for (const k of Object.keys(swap)) { arch = arch.split(k).join(String(swap[k])); } const have = await kw('ir.ui.view', 'search', [[['name', '=', name]]]); if (have.length) { await kw('ir.ui.view', 'write', [have, { arch_db: arch }]); return have[0]; } return kw('ir.ui.view', 'create', [Object.assign({ name, arch_db: arch }, vals)]); };
  out.vForm = await view('x_pickup_done.form', { model: 'x_pickup_done', type: 'form' }, 'pickup/view_pickup_done_form.xml', { '__DONE__': out.done });
  for (const [name, parentName, file] of [['smb.shop.sale.order.list.pickup', 'smb.shop.sale.order.list', 'pickup/view_shop_list_pickup.xml'], ['smb.shop.sale.order.form.pickup', 'smb.shop.sale.order.form', 'pickup/view_shop_form_pickup.xml']]) {
    const parent = await one('ir.ui.view', [['name', '=', parentName], ['model', '=', 'sale.order']], ['type']);
    out[name] = await view(name, { model: 'sale.order', type: parent.type, inherit_id: parent.id, mode: 'extension', priority: 120 }, file, { '__PICKED__': out.picked });
  }
  return out;
})().then(o => { window.__PICKUP_OUT = o; }, e => { window.__PICKUP_OUT = { err: String(e.message || e) }; });
