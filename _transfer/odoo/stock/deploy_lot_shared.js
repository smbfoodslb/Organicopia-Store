// Lots shared between companies: automation on stock.lot (SMB, 30 Nov 2026). await smbDeployLotShared(RAW). Idempotent.
async function smbDeployLotShared(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const code = await (await fetch(RAW + 'auto_lot_shared.py')).text();
  const M = (await kw('ir.model', 'search', [[['model', '=', 'stock.lot']]]))[0];
  const F = (await kw('ir.model.fields', 'search', [[['model', '=', 'stock.lot'], ['name', '=', 'company_id']]]))[0];
  const NAME = 'Lot: shared between companies';
  let au = (await kw('base.automation', 'search', [[['name', '=', NAME]]]))[0];
  if (!au) au = await kw('base.automation', 'create', [{ name: NAME, model_id: M, trigger: 'on_create_or_write', trigger_field_ids: [[6, 0, [F]]], action_server_ids: [[0, 0, { name: NAME + ' (code)', model_id: M, state: 'code', code }]] }]);
  const act = (await kw('base.automation', 'read', [[au], ['action_server_ids']]))[0].action_server_ids[0];
  await kw('ir.actions.server', 'write', [[act], { code }]);
  return { automation: au, action: act };
}
