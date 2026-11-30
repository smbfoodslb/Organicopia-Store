// MO · Multiple: "Create and produce all" (SMB, 30 Nov 2026). await smbDeployMoProduce(RAW). Idempotent.
async function smbDeployMoProduce(RAW) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const mo = (await kw('ir.actions.server', 'search', [[['name', '=', 'Manufacturing entry: create and confirm']]]))[0];
  const dis = (await kw('ir.actions.server', 'search', [[['name', '=', 'Manufacturing entry: discard draft']]]))[0];
  await kw('ir.actions.server', 'write', [[mo], { code: await get('action_mo_batch.py') }]);
  const v = (await kw('ir.ui.view', 'search', [[['name', '=', 'x_mo_batch.form']]]))[0];
  await kw('ir.ui.view', 'write', [[v], { arch: (await get('view_mo_batch_form.xml')).split('__MO_ACT__').join(String(mo)).split('__DISCARD_ACT__').join(String(dis)) }]);
  return { moAct: mo, discard: dis, view: v };
}
