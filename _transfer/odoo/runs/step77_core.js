/* Installs planned runs and the Runs board (owner, 28 Dec 2026) on the database of the open tab. runsInstall({host, dry}).
   Every text edit must match exactly once in what the database holds, otherwise nothing at all is written. Safe to run again. */
window.runsInstall = async function (o) {
  if (location.host !== o.host) { throw new Error('This tab is on ' + location.host); }
  const rpc = async (m, f, a, k) => { const j = await (await fetch('/web/dataset/call_kw/' + m + '/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: f, args: a || [], kwargs: k || {} } }) })).json(); if (j.error) { throw new Error(m + '.' + f + ': ' + (j.error.data && j.error.data.message || j.error.message)); } return j.result; };
  const one = async (m, d, fl, ctx) => { const r = await rpc(m, 'search_read', [d], { fields: fl, context: ctx || {} }); if (r.length !== 1) { throw new Error(m + ' ' + JSON.stringify(d) + ': ' + r.length + ' found'); } return r[0]; };
  const id = r => Array.isArray(r) ? r[0] : r, log = [], B = window.RUNS_BUNDLE;
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const act = n => one('ir.actions.server', [['name', '=', n], ['usage', '=', 'ir_actions_server']], ['code', 'name']);
  const run = await one('ir.model', [['model', '=', 'x_delivery_run']], ['model']);
  const att = await one('ir.attachment', [['url', '=', '/smb/delivery-planner.js']], ['url']);
  const js = await (await fetch('/smb/delivery-planner.js?x=' + Date.now(), { cache: 'no-store' })).text();
  const T = {
    planner: { id: att.id, t: js }, finish: await act('Delivery run: finish save'), send: await act('Delivery run: send to driver'), complete: await act('Delivery run: mark completed'),
    form: await one('ir.ui.view', [['model', '=', 'x_delivery_run'], ['type', '=', 'form'], ['mode', '=', 'primary']], ['arch_db', 'name']), prepare: await one('ir.ui.view', [['key', '=', 'website.smb_to_make']], ['arch_db', 'name'])
  };
  const N = {}, bad = [];
  for (const k in T) {
    let s = k === 'planner' ? T[k].t : T[k].code !== undefined ? T[k].code : T[k].arch_db; const was = await sha(s); let done = 0, ed = B.edits[k];
    for (const [a, b] of ed) { if (s.indexOf(b) >= 0 && b.indexOf(a) < 0 || (b.indexOf(a) >= 0 && s.split(b).length === 2)) { done++; continue; } const n = s.split(a).length - 1; if (n !== 1) { bad.push(k + ' x' + n + ': ' + a.slice(0, 60)); continue; } s = s.replace(a, () => b); }
    N[k] = s; log.push(k + ' #' + T[k].id + ' ' + was.slice(0, 10) + ' > ' + (await sha(s)).slice(0, 10) + (done ? ' (' + done + ' already in)' : ''));
  }
  if (bad.length) { throw new Error('Nothing written. ' + bad.join(' | ')); }
  const ready = await act('Order: Mark Ready'), notr = await act('Order: Not ready'), prep = await one('ir.ui.view', [['key', '=', 'website.smb_to_make']], ['group_ids', 'visibility']);
  if (!(await rpc('ir.actions.server', 'search_count', [[['name', '=', 'Kit installer: write a website file']]]))) { throw new Error('The kit file writer is missing. Nothing written.'); }
  if (o.dry) { return log.concat('dry run, nothing written').join('\n'); }
  /* fields first */
  for (const [name, desc, ttype] of [['x_plan', 'Plan only', 'boolean'], ['x_seq', 'Leaves in this order', 'integer']]) {
    if (!(await rpc('ir.model.fields', 'search_count', [[['model', '=', 'x_delivery_run'], ['name', '=', name]]]))) { log.push(name + ' field ' + id(await rpc('ir.model.fields', 'create', [[{ name: name, field_description: desc, model_id: run.id, ttype: ttype, state: 'manual', copied: false }]]))); }
  }
  const open = await rpc('x_delivery_run', 'search_read', [[['x_state', 'in', ['draft', 'sent']]]], { fields: ['x_date', 'x_seq'], order: 'x_date, id' }), cnt = {};
  for (const r of open) { cnt[r.x_date] = (cnt[r.x_date] || 0) + 1; if (!r.x_seq) { await rpc('x_delivery_run', 'write', [[r.id], { x_seq: cnt[r.x_date] }]); } }
  /* board page */
  const arch = B.board.replace('READYID', ready.id).replace('NOTREADYID', notr.id);
  let bv = (await rpc('ir.ui.view', 'search', [[['key', '=', 'website.smb_runs_board']]]))[0];
  if (bv) { await rpc('ir.ui.view', 'write', [[bv], { arch_db: arch }]); }
  else { bv = id(await rpc('ir.ui.view', 'create', [[{ name: 'Runs board', key: 'website.smb_runs_board', type: 'qweb', arch_db: arch, visibility: prep.visibility, group_ids: [[6, 0, prep.group_ids]] }]])); }
  let pg = (await rpc('website.page', 'search', [[['url', '=', '/to-make/runs']]]))[0];
  if (!pg) { pg = id(await rpc('website.page', 'create', [[{ url: '/to-make/runs', view_id: bv, is_published: true, website_indexed: false }]])); }
  const av = (await rpc('ir.ui.view', 'read', [[bv], ['visibility', 'group_ids']]))[0]; log.push('board view ' + bv + ' page ' + pg + ' ' + av.visibility + ' ' + av.group_ids);
  /* tile before Prepare */
  const pm = await one('ir.ui.menu', [['name', '=', 'Prepare'], ['parent_id', '=', false]], ['sequence', 'group_ids']);
  let ua = (await rpc('ir.actions.act_url', 'search', [[['url', '=', '/to-make/runs']]]))[0]; if (!ua) { ua = id(await rpc('ir.actions.act_url', 'create', [[{ name: 'Runs', url: '/to-make/runs', target: 'self' }]])); }
  let mn = (await rpc('ir.ui.menu', 'search', [[['action', '=', 'ir.actions.act_url,' + ua]]]))[0];
  if (!mn) { mn = id(await rpc('ir.ui.menu', 'create', [[{ name: 'Runs', sequence: pm.sequence - 1, action: 'ir.actions.act_url,' + ua, group_ids: [[6, 0, pm.group_ids]] }]])); }
  if (B.icon) { await rpc('ir.ui.menu', 'write', [[mn], { web_icon_data: B.icon }]); }
  const xid = 'menu_app_' + mn; if (!(await rpc('ir.model.data', 'search_count', [[['module', '=', 'smb'], ['name', '=', xid]]]))) { await rpc('ir.model.data', 'create', [[{ module: 'smb', name: xid, model: 'ir.ui.menu', res_id: mn, noupdate: true }]]); }
  log.push('tile menu ' + mn + ' action ' + ua);
  /* the edited texts: guards first, planner last */
  for (const k of ['send', 'complete', 'finish']) { await rpc('ir.actions.server', 'write', [[T[k].id], { code: N[k] }]); }
  for (const k of ['form', 'prepare']) { await rpc('ir.ui.view', 'write', [[T[k].id], { arch_db: N[k] }]); }
  /* Odoo 20 refuses script files over RPC: the kit's own small server action writes them */
  const w = (await rpc('ir.actions.server', 'search_read', [[['name', '=', 'Kit installer: write a website file'], ['code', 'ilike', "'raw': v['content'].encode('utf-8'), 'url': v['url']"]]], { fields: ['name'], order: 'id desc', limit: 1 }))[0], am = (await rpc('ir.attachment', 'read', [[att.id], ['name', 'url', 'mimetype']]))[0];
  await rpc('ir.actions.server', 'run', [[w.id]], { context: { kit_asset: { id: att.id, name: am.name, content: N.planner, url: am.url, mimetype: am.mimetype } } });
  /* a new address so browsers fetch the new planner */
  const pv = await one('ir.ui.view', [['key', '=', 'website.smb_delivery_planner']], ['arch_db']), v = (await sha(N.planner)).slice(0, 8);
  await rpc('ir.ui.view', 'write', [[pv.id], { arch_db: pv.arch_db.replace(/delivery-planner\.js\?v=[0-9a-f]+/, 'delivery-planner.js?v=' + v) }]); log.push('planner view ' + pv.id + ' v=' + v);
  return log.join('\n');
};
