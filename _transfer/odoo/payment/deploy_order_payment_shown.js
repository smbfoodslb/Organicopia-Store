// "Received" on the sales order (SMB, 25 Dec 2026): run in the browser console of the database, signed in as admin,
// after window.rpc is defined and NOTE holds the text of order_payment_note.py. Makes: sale.order.x_payment_ids
// (one2many), sale.order.x_advance_paid (computed), a window action, a stat button view, the note automation.
window.installOrderPayShown = async (NOTE) => {
  const o = {};
  const M = Object.fromEntries((await rpc('ir.model', 'search_read', [[['model', 'in', ['sale.order', 'account.payment']]], ['model']])).map(m => [m.model, m.id]));
  const fld = async (name, vals) => { const ex = await rpc('ir.model.fields', 'search', [[['model', '=', 'sale.order'], ['name', '=', name]]]); return ex.length ? ex[0] : await rpc('ir.model.fields', 'create', [Object.assign({name, model_id: M['sale.order']}, vals)]); };
  o.f1 = await fld('x_payment_ids', {ttype: 'one2many', relation: 'account.payment', relation_field: 'x_sale_order_id', field_description: 'Payments received for this order', copied: false});
  o.f2 = await fld('x_advance_paid', {ttype: 'float', field_description: 'Received', store: false, readonly: true, copied: false, depends: 'x_payment_ids.amount,x_payment_ids.state',
    compute: "for r in self:\n    r['x_advance_paid'] = sum(p.amount for p in r.sudo().x_payment_ids if p.state in ('in_process', 'paid') and p.payment_type == 'inbound')\n",
    help: 'Customer payments recorded for this order with "Payment received", confirmed. They are applied to the invoice when it is posted.'});
  const one = async (model, name, vals) => { const ex = await rpc(model, 'search', [[['name', '=', name]]], {context: {active_test: false}}); if (ex.length) { await rpc(model, 'write', [ex, vals]); return ex[0]; } return await rpc(model, 'create', [Object.assign({name}, vals)]); };
  o.win = await one('ir.actions.act_window', 'Payments received for this order', {res_model: 'account.payment', view_mode: 'list,form', domain: "[('x_sale_order_id', '=', active_id)]", context: "{'create': False}"});
  const base = (await rpc('ir.ui.view', 'search', [[['model', '=', 'sale.order'], ['name', '=', 'sale.order.form'], ['inherit_id', '=', false]]]))[0];
  o.view = await one('ir.ui.view', 'sale.order.form.smb.payment.received.stat', {model: 'sale.order', inherit_id: base, priority: 99, arch_db: `<data><xpath expr="//div[@name='button_box']" position="inside"><button name="${o.win}" type="action" class="oe_stat_button" icon="payments" invisible="not x_advance_paid"><field name="x_advance_paid" widget="statinfo" string="Received"/></button></xpath></data>`});
  const name = 'Payment received for a sales order: note on the order';
  const ex = await rpc('base.automation', 'search_read', [[['name', '=', name]], ['action_server_ids']], {context: {active_test: false}});
  const tf = await rpc('ir.model.fields', 'search', [[['model', '=', 'account.payment'], ['name', 'in', ['state', 'name']]]]);
  if (ex.length) { await rpc('base.automation', 'write', [[ex[0].id], {trigger_field_ids: [[6, 0, tf]]}]); await rpc('ir.actions.server', 'write', [ex[0].action_server_ids, {code: NOTE}]); o.auto = ex[0].id; o.autoAct = ex[0].action_server_ids[0]; }
  else { o.auto = await rpc('base.automation', 'create', [{name, model_id: M['account.payment'], trigger: 'on_write', trigger_field_ids: [[6, 0, tf]], filter_domain: "[('x_sale_order_id', '!=', False), ('state', 'in', ('in_process', 'paid'))]", action_server_ids: [[0, 0, {name, model_id: M['account.payment'], state: 'code', code: NOTE}]]}]); o.autoAct = (await rpc('base.automation', 'read', [[o.auto], ['action_server_ids']]))[0].action_server_ids[0]; }
  return o;
};
