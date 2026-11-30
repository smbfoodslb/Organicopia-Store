// Organicopia retail name: shown under the product name + follows a rename (SMB, 30 Nov 2026).
// await smbDeployRetailName(RAW) on an Odoo page. Idempotent.
async function smbDeployRetailName(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const one = async (m, d) => (await kw(m, 'search', [d]))[0];
  const out = {};
  const T = await one('ir.model', [['model', '=', 'product.template']]);
  let f = await one('ir.model.fields', [['model', '=', 'product.template'], ['name', '=', 'x_retail_names']]);
  const comp = await get('compute_retail_names.py');
  if (!f) f = await kw('ir.model.fields', 'create', [{ model_id: T, name: 'x_retail_names', ttype: 'char', field_description: 'Organicopia website name', state: 'manual', store: false, readonly: true, depends: 'product_variant_ids.x_retail_name', compute: comp }]);
  else await kw('ir.model.fields', 'write', [[f], { compute: comp }]);
  out.field = f;
  const base = await one('ir.ui.view', [['model', '=', 'product.template'], ['type', '=', 'form'], ['inherit_id', '=', false], ['mode', '=', 'primary'], ['name', '=', 'product.template.common.form']]);
  const arch = await get('view_retail_name_hint.xml');
  let v = await one('ir.ui.view', [['name', '=', 'product.template.form.smb.retail.name']]);
  if (!v) v = await kw('ir.ui.view', 'create', [{ name: 'product.template.form.smb.retail.name', model: 'product.template', inherit_id: base, arch }]);
  else await kw('ir.ui.view', 'write', [[v], { arch }]);
  out.view = v;
  const code = await get('auto_retail_name_follow.py');
  const nameF = await one('ir.model.fields', [['model', '=', 'product.template'], ['name', '=', 'name']]);
  let au = await one('base.automation', [['name', '=', 'Product renamed: Organicopia website name follows']]);
  if (!au) au = await kw('base.automation', 'create', [{ name: 'Product renamed: Organicopia website name follows', model_id: T, trigger: 'on_write', trigger_field_ids: [[6, 0, [nameF]]], action_server_ids: [[0, 0, { name: 'Product renamed: Organicopia website name follows (code)', model_id: T, state: 'code', code }]] }]);
  else { const a = (await kw('base.automation', 'read', [[au], ['action_server_ids']]))[0].action_server_ids[0]; await kw('ir.actions.server', 'write', [[a], { code }]); }
  out.automation = au;
  out.action = (await kw('base.automation', 'read', [[au], ['action_server_ids']]))[0].action_server_ids[0];
  return out;
}
