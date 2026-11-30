// MO · Multiple: "Discard" button on a draft entry (SMB, 30 Nov 2026). await smbDeployMoDiscard(RAW). Idempotent.
async function smbDeployMoDiscard(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const M = (await kw('ir.model', 'search', [[['model', '=', 'x_mo_batch']]]))[0];
  const NAME = 'Manufacturing entry: discard draft';
  const code = await get('action_mo_batch_discard.py');
  let act = (await kw('ir.actions.server', 'search', [[['name', '=', NAME]]]))[0];
  if (!act) act = await kw('ir.actions.server', 'create', [{ name: NAME, model_id: M, state: 'code', code }]); else await kw('ir.actions.server', 'write', [[act], { code }]);
  const mo = (await kw('ir.actions.server', 'search', [[['name', '=', 'Manufacturing entry: create and confirm']]]))[0];
  const v = (await kw('ir.ui.view', 'search', [[['name', '=', 'x_mo_batch.form']]]))[0];
  const arch = (await get('view_mo_batch_form.xml')).split('__MO_ACT__').join(String(mo)).split('__DISCARD_ACT__').join(String(act));
  await kw('ir.ui.view', 'write', [[v], { arch }]);
  return { action: act, view: v, moAct: mo };
}
