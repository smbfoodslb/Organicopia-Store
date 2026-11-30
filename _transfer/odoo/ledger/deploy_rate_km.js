// Team Ledger: "Rate per km ($)" setting instead of the fixed $0.20 (SMB, 30 Nov 2026). Run in the browser on an
// Odoo page of the target database: await smbDeployRateKm(RAW) where RAW is the raw.githubusercontent base of this
// folder at a fixed commit. Idempotent: creates only what is missing; each code patch must hit exactly once.
async function smbDeployRateKm(RAW, RATE) {
  const kw = (m, meth, a, k) => fetch('/web/dataset/call_kw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: meth, args: a, kwargs: k || {} } }) }).then(r => r.json()).then(r => { if (r.error) throw new Error(m + '.' + meth + ': ' + r.error.data.message); return r.result; });
  const get = async f => (await fetch(RAW + f)).text();
  const one = async (model, dom) => (await kw(model, 'search', [dom]))[0];
  const out = {};
  const byName = async (model, name) => one(model, [['name', '=', name]]);
  // 1. settings model with one record
  let M = await one('ir.model', [['model', '=', 'x_ledger_setting']]);
  if (!M) M = await kw('ir.model', 'create', [{ model: 'x_ledger_setting', name: 'Team Ledger settings', state: 'manual', is_mail_thread: true, field_id: [[0, 0, { name: 'x_name', ttype: 'char', field_description: 'Name', state: 'manual' }], [0, 0, { name: 'x_rate_km', ttype: 'float', field_description: 'Rate per km ($)', state: 'manual', tracking: 1 }]] }]);
  out.model = M;
  const grpShop = 111;
  const acc30 = await one('ir.model.access', [['model_id', '=', M], ['group_id', '=', 30]]);
  if (acc30) await kw('ir.model.access', 'write', [[acc30], { perm_create: true }]);
  else await kw('ir.model.access', 'create', [{ name: 'ledger_setting_owner', model_id: M, group_id: 30, perm_read: true, perm_write: true, perm_create: true, perm_unlink: false }]);
  if (!(await one('ir.model.access', [['model_id', '=', M], ['group_id', '=', grpShop]]))) await kw('ir.model.access', 'create', [{ name: 'ledger_setting_shop', model_id: M, group_id: grpShop, perm_read: true, perm_write: false, perm_create: false, perm_unlink: false }]);
  let S = await one('x_ledger_setting', []);
  if (!S) S = await kw('x_ledger_setting', 'create', [{ x_name: 'Team Ledger settings', x_rate_km: RATE }]);
  out.setting = S;
  // 2. fields on the ledger entry: the rate used (stored) and the current rate (for the form text)
  const E = await one('ir.model', [['model', '=', 'x_staff_entry']]);
  const mkF = async (vals) => { let id = await one('ir.model.fields', [['model', '=', 'x_staff_entry'], ['name', '=', vals.name]]); if (!id) id = await kw('ir.model.fields', 'create', [Object.assign({ model_id: E, state: 'manual' }, vals)]); return id; };
  out.f_rate = await mkF({ name: 'x_rate_km', ttype: 'float', field_description: 'Rate per km ($)', copied: false });
  out.f_now = await mkF({ name: 'x_rate_now', ttype: 'float', field_description: 'Current rate per km ($)', store: false, readonly: true, compute: "rate = self.env['x_ledger_setting'].sudo().search([], limit=1).x_rate_km\nfor r in self:\n    r['x_rate_now'] = rate" });
  // backfill: vehicle entries of an owner's car saved at $0.20 (no automation listens to x_rate_km)
  const old = await kw('x_staff_entry', 'search', [[['x_type', '=', 'vehicle'], ['x_vehicle', 'in', ['melissa', 'serge']], ['x_rate_km', '=', 0]]]);
  if (old.length) await kw('x_staff_entry', 'write', [old, { x_rate_km: 0.20 }]);
  out.backfilled = old.length;
  // 3. form + window action + menu
  let V = await byName('ir.ui.view', 'x_ledger_setting.form');
  const arch = await get('view_rate_km_form.xml');
  if (!V) V = await kw('ir.ui.view', 'create', [{ name: 'x_ledger_setting.form', model: 'x_ledger_setting', type: 'form', arch }]); else await kw('ir.ui.view', 'write', [[V], { arch }]);
  out.view = V;
  let A = await one('ir.actions.act_window', [['res_model', '=', 'x_ledger_setting']]);
  if (!A) A = await kw('ir.actions.act_window', 'create', [{ name: 'Rate per km', res_model: 'x_ledger_setting', view_mode: 'form', res_id: S, view_id: V, target: 'current' }]);
  out.action = A;
  const root = await one('ir.ui.menu', [['name', '=', 'Team Ledger'], ['parent_id', '=', false]]);
  let MN = await one('ir.ui.menu', [['parent_id', '=', root], ['name', '=', 'Rate per km']]);
  if (!MN) MN = await kw('ir.ui.menu', 'create', [{ name: 'Rate per km', parent_id: root, action: 'ir.actions.act_window,' + A, sequence: 9, group_ids: [[6, 0, [30]]] }]);
  out.menu = MN;
  // 4. code patches
  const patch = async (name, pairs) => {
    const id = await one('ir.actions.server', [['name', '=', name]]);
    let code = (await kw('ir.actions.server', 'read', [[id], ['code']]))[0].code;
    if (code.includes('x_ledger_setting')) return id + ' already';
    for (const [a, b] of pairs) { const n = code.split(a).length - 1; if (n !== 1) throw new Error(name + ': "' + a.slice(0, 50) + '" found ' + n + ' times'); code = code.replace(a, b); }
    await kw('ir.actions.server', 'write', [[id], { code }]);
    return id;
  };
  const GET = "_ls = env['x_ledger_setting'].sudo().search([], limit=1)\nif not _ls:\n    raise UserError('Set the rate per km first: Team Ledger > Rate per km.')\nRATE_KM = _ls.x_rate_km  # Team Ledger > Rate per km (owner, 30 Nov 2026; was a fixed 0.20)\n";
  out.a_create = await patch('Staff ledger: tidy new entry', [
    ['RATE_KM = 0.20\n', GET],
    ["        vals['x_amount'] = round(r.x_km * RATE_KM, 2) if owner else 0.0\n", "        vals['x_rate_km'] = RATE_KM if owner else 0.0\n        vals['x_amount'] = round(r.x_km * RATE_KM, 2) if owner else 0.0\n"]]);
  out.a_km = await patch('Staff ledger: km changed', [
    ['RATE_KM = 0.20\n', GET],
    ["        'x_amount': round(r.x_km * RATE_KM, 2) if owner else 0.0,\n", "        'x_rate_km': (r.x_rate_km or RATE_KM) if owner else 0.0,  # keeps the rate the entry was saved with\n        'x_amount': round(r.x_km * (r.x_rate_km or RATE_KM), 2) if owner else 0.0,\n"]]);
  out.a_stmt = await patch('Staff statement: build', [
    ["# Shows what is not settled yet", "# x_ledger_setting: the vehicle title shows the rate(s) of the entries listed (30 Nov 2026).\n# Shows what is not settled yet"],
    ["('vehicle', 'Vehicle use ($0.20 per km)')", "('vehicle', 'Vehicle use')"],
    ["        rows = ent.filtered(lambda r: r.x_type == key)\n", "        rows = ent.filtered(lambda r: r.x_type == key)\n        if key == 'vehicle':\n            rates = sorted(set(x for x in rows.mapped('x_rate_km') if x))\n            if rates:\n                title = 'Vehicle use (%s per km)' % ' / '.join('$%.2f' % x for x in rates)\n"]]);
  // 5. vehicle form text shows the current rate
  const VV = await byName('ir.ui.view', 'x_staff_entry.form.vehicle');
  let va = (await kw('ir.ui.view', 'read', [[VV], ['arch_db']]))[0].arch_db;
  if (!va.includes('x_rate_now')) {
    const a = 'save. $0.20 per km goes to the owner of the vehicle;';
    if (va.split(a).length !== 2) throw new Error('vehicle view text not found');
    va = va.replace(a, 'save. $<field name="x_rate_now" class="d-inline" digits="[16,2]"/> per km goes to the owner of the vehicle;');
    await kw('ir.ui.view', 'write', [[VV], { arch: va }]);
  }
  out.vehicle_view = VV;
  return out;
}
