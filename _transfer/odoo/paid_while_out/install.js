// paidWhileOut(base, {dry}) : base = raw.githubusercontent URL of this folder. Works on the test copy and live.
window.paidWhileOut = async (base, o = {}) => {
  const T = async (m, f, a = [], k = {}) => { const r = await fetch('/web/dataset/call_kw/' + m + '/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'call', params: { model: m, method: f, args: a, kwargs: k } }) }); const j = await r.json(); if (j.error) throw new Error(m + '.' + f + ': ' + (j.error.data && j.error.data.message || j.error.message).slice(0, 400)); return j.result; };
  const sh = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
  const get = async f => { const r = await fetch(base + f, { cache: 'no-store' }); if (!r.ok) throw new Error(f + ' ' + r.status); return await r.text(); };
  if (location.host !== o.host) throw new Error('wrong host ' + location.host);
  const out = { host: location.host }, A = { 1371: ['action_entry_confirm.py', '2c3942808f'], 1496: ['action_entry_confirm_recorded.py', 'add4601f6e'], 1400: ['action_run_finish.py', '60f8836e55'], 1514: ['auto_delivery_report.py', 'f44d790979'] };
  const plan = {};
  for (const id in A) { const now = (await T('ir.actions.server', 'read', [[+id], ['code']]))[0].code, neu = (await get(A[id][0])).trim(), h = await sh(now); if (h !== A[id][1] && now.trim() !== neu && !(o.from && o.from[id] === h)) throw new Error('action ' + id + ' changed: ' + h); plan[id] = neu; }
  const V = {}; for (const id of [5244, 5242, 5269]) V[id] = (await T('ir.ui.view', 'read', [[id], ['arch_db']]))[0].arch_db;
  const one = (s, a, b) => { if (s.includes(b)) return s; if (s.split(a).length !== 2) throw new Error('view text: ' + a.slice(0, 60) + ' ' + (s.split(a).length - 1)); return s.replace(a, () => b); };
  V[5244] = one(V[5244], '<sheet>', '<sheet>\n    <div class="alert alert-danger" role="alert" invisible="not x_paid_info"><field name="x_paid_info" nolabel="1" readonly="1"/></div>');
  if (!V[5242].includes('x_paid_info')) { const i = V[5242].indexOf('<field name="x_name"'), e = V[5242].indexOf('/>', i) + 2; if (i < 0) throw new Error('list'); V[5242] = V[5242].slice(0, e) + '\n    <field name="x_paid_info" string="Check" decoration-danger="1"/>' + V[5242].slice(e); }
  const a = `<div t-elif="en and en.x_state == 'rejected' and 'By Whish' in (en.x_name or '')"`;
  V[5269] = one(V[5269], a, `<div t-elif="en and en.x_state == 'rejected' and (en.x_name or '').startswith('Already paid:')" class="st ok">Already paid<t t-if="len(st.get('cash')) &gt; 1"> for <t t-out="c['order']"/></t>: nothing to collect</div>\n                  ` + a);
  if (!V[5269].includes('var opened = Date.now()')) { const b = V[5269].lastIndexOf('})();'); if (b < 0) throw new Error('page js'); V[5269] = V[5269].slice(0, b) + `/* 30 Dec 2026 (owner): when the driver comes back to this page (from Google Maps, or the phone was locked) it loads again,
             so an order paid meanwhile shows as paid. Not while he is typing or answering a question, nor without internet. */
          var opened = Date.now(), busy = false;
          document.addEventListener('input', function () { busy = true; });
          document.addEventListener('click', function (e) { if (e.target.closest &amp;&amp; e.target.closest('button, .retl')) { busy = true; } });
          function again() { if (document.hidden || busy || Date.now() - opened &lt; 20000) { return; }
            fetch(location.href.split('#')[0], { cache: 'no-store' }).then(function (r) { if (r.ok &amp;&amp; !busy) { location.reload(); } }).catch(function () { }); }
          document.addEventListener('visibilitychange', again); window.addEventListener('pageshow', function (e) { if (e.persisted) { again(); } });
        ` + V[5269].slice(b); }
  if (o.dry) return JSON.stringify(Object.assign(out, { dry: true }));
  const mid = async m => (await T('ir.model', 'search', [[['model', '=', m]]]))[0], em = await mid('x_staff_entry');
  const fld = async (name, vals) => { const f = await T('ir.model.fields', 'search', [[['model', '=', 'x_staff_entry'], ['name', '=', name]]]); if (f.length) { const { compute, depends } = vals; if (compute) await T('ir.model.fields', 'write', [f, { compute, depends }]); return f[0]; } return (await T('ir.model.fields', 'create', [[Object.assign({ model_id: em, name, state: 'manual' }, vals)]]))[0]; };
  out.f1 = await fld('x_paid_meanwhile', { ttype: 'float', field_description: 'Paid while the run was out' });
  out.f2 = await fld('x_paid_info', { ttype: 'char', field_description: 'Already paid?', store: false, readonly: true, compute: (await get('compute_paid_info.py')).trim(), depends: 'x_type,x_state,x_payment_id,x_input,x_expected,x_paid_meanwhile,x_invoice_id,x_sale_id' });
  for (const id in plan) await T('ir.actions.server', 'write', [[+id], { code: plan[id] }]);
  for (const id in V) await T('ir.ui.view', 'write', [[+id], { arch_db: V[id] }]);
  const auto = async (N, file, model, field, trigger, dom) => {
    const code = (await get(file)).trim();
    const au = await T('base.automation', 'search_read', [[['name', '=', N]], ['id', 'action_server_ids']], { context: { active_test: false } });
    if (au.length) { await T('ir.actions.server', 'write', [au[0].action_server_ids, { code }]); return [au[0].id, au[0].action_server_ids]; }
    const m = await mid(model), tf = await T('ir.model.fields', 'search', [[['model', '=', model], ['name', '=', field]]]);
    const id = (await T('base.automation', 'create', [[{ name: N, model_id: m, trigger, trigger_field_ids: [[6, 0, tf]], filter_domain: dom, action_server_ids: [[0, 0, { name: N, model_id: m, state: 'code', code, usage: 'base_automation' }]] }]]))[0];
    return [id, (await T('base.automation', 'read', [[id], ['action_server_ids']]))[0].action_server_ids];
  };
  out.auto = [await auto('Driver page: payment registered while the run is out', 'auto_payment_while_out.py', 'account.move', 'amount_residual', 'on_create_or_write', "[('move_type', '=', 'out_invoice'), ('state', '=', 'posted')]"),
    await auto('Driver page: payment taken back while the run is out', 'auto_payment_taken_back.py', 'account.payment', 'state', 'on_write', "[('payment_type', '=', 'inbound'), ('state', 'in', ('draft', 'canceled'))]")];
  return JSON.stringify(out);
};
