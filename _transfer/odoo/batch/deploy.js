// Deploy "several products" scrap and MO entries + MO confirm warning (SMB, 29 Nov 2026). Run in the browser on an
// Odoo page of the target database: await smbDeployBatch(RAW) where RAW is the raw.githubusercontent base of this
// folder at a fixed commit. Creates only what does not exist yet; returns the ids made.
async function smbDeployBatch(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const out = {};
  const mid = async m => (await kw('ir.model', 'search', [[['model', '=', m]]]))[0];
  const fid = async (m, n) => (await kw('ir.model.fields', 'search', [[['model', '=', m], ['name', '=', n]]]))[0];
  const mkModel = async (model, name) => { let id = await mid(model); if (!id) { id = await kw('ir.model', 'create', [{ model, name, state: 'manual', order: 'id desc', field_id: [[0, 0, { name: 'x_name', ttype: 'char', field_description: 'Name', state: 'manual' }]] }]); } return id; };
  const mkField = async (model, vals) => { let id = await fid(model, vals.name); if (!id) { id = await kw('ir.model.fields', 'create', [Object.assign({ model_id: await mid(model), state: 'manual' }, vals)]); } return id; };
  const SEL = [[0, 0, { value: 'draft', name: 'Draft', sequence: 1 }], [0, 0, { value: 'done', name: 'Done', sequence: 2 }]];
  // models
  out.m = {};
  for (const [m, n] of [['x_scrap_batch', 'Scrap entry (several products)'], ['x_scrap_batch_line', 'Scrap entry line'], ['x_mo_batch', 'Manufacturing entry (several products)'], ['x_mo_batch_line', 'Manufacturing entry line']]) out.m[m] = await mkModel(m, n);
  // header fields
  for (const m of ['x_scrap_batch', 'x_mo_batch']) {
    await mkField(m, { name: 'x_company_id', ttype: 'many2one', relation: 'res.company', field_description: 'Company', on_delete: 'restrict' });
    await mkField(m, { name: 'x_employee_id', ttype: 'many2one', relation: 'hr.employee.public', field_description: m === 'x_mo_batch' ? 'Produced by' : 'Scrapped by', on_delete: 'set null' });
    await mkField(m, { name: 'x_signature', ttype: 'binary', field_description: 'Signature' });
    await mkField(m, { name: 'x_state', ttype: 'selection', field_description: 'Status', selection_ids: SEL });
    await mkField(m, { name: 'x_date', ttype: 'datetime', field_description: 'Done on' });
    await mkField(m, { name: 'x_note', ttype: 'text', field_description: 'Note' });
  }
  await mkField('x_scrap_batch', { name: 'x_reason_ids', ttype: 'many2many', relation: 'stock.scrap.reason.tag', relation_table: 'x_scrap_batch_reason_rel', column1: 'batch_id', column2: 'tag_id', field_description: 'Reason' });
  await mkField('x_mo_batch', { name: 'x_date_start', ttype: 'datetime', field_description: 'Scheduled' });
  await mkField('x_mo_batch', { name: 'x_pin', ttype: 'char', field_description: "Melissa's PIN", copied: false });
  await mkField('x_mo_batch', { name: 'x_pin_ok', ttype: 'boolean', field_description: 'PIN accepted', copied: false });
  // line fields
  await mkField('x_scrap_batch_line', { name: 'x_batch_id', ttype: 'many2one', relation: 'x_scrap_batch', field_description: 'Entry', on_delete: 'cascade', required: true });
  await mkField('x_scrap_batch_line', { name: 'x_product_id', ttype: 'many2one', relation: 'product.product', field_description: 'Product', on_delete: 'restrict' });
  await mkField('x_scrap_batch_line', { name: 'x_qty', ttype: 'float', field_description: 'Quantity' });
  await mkField('x_scrap_batch_line', { name: 'x_uom_id', ttype: 'many2one', relation: 'uom.uom', field_description: 'Unit', related: 'x_product_id.uom_id', readonly: true, store: false });
  await mkField('x_scrap_batch_line', { name: 'x_lot_id', ttype: 'many2one', relation: 'stock.lot', field_description: 'Lot', on_delete: 'set null' });
  await mkField('x_scrap_batch_line', { name: 'x_reason_ids', ttype: 'many2many', relation: 'stock.scrap.reason.tag', relation_table: 'x_scrap_line_reason_rel', column1: 'line_id', column2: 'tag_id', field_description: 'Reason' });
  await mkField('x_scrap_batch_line', { name: 'x_scrap_id', ttype: 'many2one', relation: 'stock.scrap', field_description: 'Scrap', on_delete: 'set null' });
  await mkField('x_mo_batch_line', { name: 'x_batch_id', ttype: 'many2one', relation: 'x_mo_batch', field_description: 'Entry', on_delete: 'cascade', required: true });
  await mkField('x_mo_batch_line', { name: 'x_product_id', ttype: 'many2one', relation: 'product.product', field_description: 'Product', on_delete: 'restrict' });
  await mkField('x_mo_batch_line', { name: 'x_qty', ttype: 'float', field_description: 'Quantity' });
  await mkField('x_mo_batch_line', { name: 'x_uom_id', ttype: 'many2one', relation: 'uom.uom', field_description: 'Unit', related: 'x_product_id.uom_id', readonly: true, store: false });
  await mkField('x_mo_batch_line', { name: 'x_mo_id', ttype: 'many2one', relation: 'mrp.production', field_description: 'Manufacturing order', on_delete: 'set null' });
  await mkField('x_scrap_batch', { name: 'x_line_ids', ttype: 'one2many', relation: 'x_scrap_batch_line', relation_field: 'x_batch_id', field_description: 'Products' });
  await mkField('x_mo_batch', { name: 'x_line_ids', ttype: 'one2many', relation: 'x_mo_batch_line', relation_field: 'x_batch_id', field_description: 'Products' });
  // computed warnings
  await mkField('x_scrap_batch', { name: 'x_short', ttype: 'text', field_description: 'Not in stock', store: false, readonly: true, depends: 'x_line_ids,x_line_ids.x_qty,x_line_ids.x_product_id,x_line_ids.x_lot_id,x_company_id,x_state', compute: await get('compute_scrap_batch_short.py') });
  await mkField('x_mo_batch', { name: 'x_short', ttype: 'text', field_description: 'Components not available', store: false, readonly: true, depends: 'x_line_ids,x_line_ids.x_qty,x_line_ids.x_product_id,x_company_id,x_state', compute: await get('compute_mo_batch_short.py') });
  out.moShort = await mkField('mrp.production', { name: 'x_short', ttype: 'text', field_description: 'Components not available', store: false, readonly: true, depends: 'state,location_src_id,move_raw_ids,move_raw_ids.product_uom_qty,move_raw_ids.product_id', compute: await get('compute_mo_short.py') });
  // access first (ir.default checks it), then defaults
  for (const m of ['x_scrap_batch', 'x_scrap_batch_line', 'x_mo_batch', 'x_mo_batch_line']) { if (!(await kw('ir.model.access', 'search', [[['model_id', '=', out.m[m]], ['group_id', '=', 77]]])).length) await kw('ir.model.access', 'create', [{ name: m + '_mrp_user', model_id: out.m[m], group_id: 77, perm_read: true, perm_write: true, perm_create: true, perm_unlink: true }]); }
  for (const m of ['x_scrap_batch', 'x_mo_batch']) {
    for (const [f, v] of [['x_state', '"draft"'], ['x_company_id', '3']]) { const id = await fid(m, f); if (!(await kw('ir.default', 'search', [[['field_id', '=', id]]])).length) await kw('ir.default', 'create', [{ field_id: id, json_value: v }]); }
  }
  // server actions + PIN automation
  const mkAct = async (name, model, code) => { let id = (await kw('ir.actions.server', 'search', [[['name', '=', name]]]))[0]; if (!id) id = await kw('ir.actions.server', 'create', [{ name, model_id: out.m[model], state: 'code', code }]); return id; };
  out.scrapAct = await mkAct('Scrap entry: scrap all', 'x_scrap_batch', await get('action_scrap_batch.py'));
  out.moAct = await mkAct('Manufacturing entry: create and confirm', 'x_mo_batch', await get('action_mo_batch.py'));
  if (!(await kw('base.automation', 'search', [[['name', '=', "Manufacturing entry: Melissa's PIN"]]])).length) {
    out.pinAuto = await kw('base.automation', 'create', [{ name: "Manufacturing entry: Melissa's PIN", model_id: out.m.x_mo_batch, trigger: 'on_create_or_write', trigger_field_ids: [[6, 0, [await fid('x_mo_batch', 'x_pin')]]], action_server_ids: [[0, 0, { name: "Manufacturing entry: Melissa's PIN", model_id: out.m.x_mo_batch, state: 'code', code: await get('auto_mo_batch_pin.py') }]] }]);
  }
  // views
  const mkView = async (name, vals) => { let id = (await kw('ir.ui.view', 'search', [[['name', '=', name]]]))[0]; if (!id) id = await kw('ir.ui.view', 'create', [Object.assign({ name }, vals)]); return id; };
  out.v = {};
  out.v.sf = await mkView('x_scrap_batch.form', { model: 'x_scrap_batch', type: 'form', arch_db: (await get('view_scrap_batch_form.xml')).split('__SCRAP_ACT__').join(String(out.scrapAct)) });
  out.v.sl = await mkView('x_scrap_batch.list', { model: 'x_scrap_batch', type: 'list', arch_db: await get('view_scrap_batch_list.xml') });
  out.v.mf = await mkView('x_mo_batch.form', { model: 'x_mo_batch', type: 'form', arch_db: (await get('view_mo_batch_form.xml')).split('__MO_ACT__').join(String(out.moAct)) });
  out.v.ml = await mkView('x_mo_batch.list', { model: 'x_mo_batch', type: 'list', arch_db: await get('view_mo_batch_list.xml') });
  out.v.mow = await mkView('mrp.production.form.smb.confirm.warning', { model: 'mrp.production', type: 'form', inherit_id: 2367, mode: 'extension', priority: 99, arch_db: await get('view_mo_confirm_warning.xml') });
  // window actions + menus (same group as the shop tiles: 77 Manufacturing / User)
  const mkWin = async (name, model) => { let id = (await kw('ir.actions.act_window', 'search', [[['name', '=', name], ['res_model', '=', model]]]))[0]; if (!id) id = await kw('ir.actions.act_window', 'create', [{ name, res_model: model, view_mode: 'list,form', target: 'current' }]); return id; };
  out.wS = await mkWin('Scrap · several products', 'x_scrap_batch');
  out.wM = await mkWin('New MOs · several products', 'x_mo_batch');
  const mkMenu = async (name, act, icon, seq) => { let id = (await kw('ir.ui.menu', 'search', [[['name', '=', name]]]))[0]; if (!id) id = await kw('ir.ui.menu', 'create', [{ name, action: 'ir.actions.act_window,' + act, group_ids: [[6, 0, [77]]], sequence: seq, web_icon: icon }]); return id; };
  out.menuM = await mkMenu('New MOs · several products', out.wM, 'mrp,static/description/icon.png', 143);
  out.menuS = await mkMenu('Scrap · several products', out.wS, 'stock,static/description/icon.png', 143);
  return out;
}
