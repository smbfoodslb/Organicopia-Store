# Builds step77_runs.js: planned runs ("Save as plan") and the Runs board (owner, 28 Dec 2026).
# The same exact-text edits are applied to the repo sources and, by the installer, to what the database holds;
# every edit must match exactly once, otherwise nothing is written.
import json, os, sys
B = os.path.dirname(os.path.abspath(__file__)) + '/..'
rd = lambda p: open(os.path.join(B, p), encoding='utf-8').read()
P, F, S, C, M, V = [], [], [], [], [], []
# ---------- planner
P.append(["'x_start', 'x_start_lat', 'x_start_lng'], order: 'id desc' })", "'x_start', 'x_start_lat', 'x_start_lng', 'x_plan'], order: 'id desc' })"])
P.append(["""    if (missing.length) { S.err = 'No location yet for: ' + missing.map(names).join(', ') + '. Press "Set pin" on the stop, then click its place on the map.'; return render(); }
""", """    /* 28 Dec 2026 (owner): a run can be saved as a PLAN while customers still have to confirm their location. Stops with no
       location at all are left out of the route and kept at the end of the list; "Save run" still wants every location. */
    var noPin = missing.map(function (s) { return s.id; }); list = list.filter(function (s) { return s.lat != null; });
    if (!list.length) { S.restore = null; S.best = null; S.route = { order: [], legs: [], km: 0, minutes: 0, nopin: noPin }; S.saved = null; drawLine(null); return render(); }
"""])
P.append(["""    S.restore = null;
    if (S.end.mode === 'last') {
      if (keepOrder)""", """    S.restore = null;
    ids = ids.filter(function (id) { return noPin.indexOf(id) < 0; });
    if (S.end.mode === 'last') {
      if (keepOrder)"""])
P.append(["S.best = { km: rt.km, minutes: rt.minutes }; } S.route = rt; S.saved = null;", "S.best = { km: rt.km, minutes: rt.minutes }; } rt.nopin = noPin; S.route = rt; S.saved = null;"])
P.append(["""  function save() {
""", """  function unsure() { return S.route.order.concat(S.route.nopin || []).map(byId).filter(function (s) { return s.pin !== 'saved'; }); }
  function save(asPlan) {
    var all = S.route.order.concat(S.route.nopin || []);
"""])
P.append(["    var approx = S.route.order.map(byId).filter(function (s) { return s.pin !== 'saved'; });\n", "    var approx = unsure();\n"])
P.append(["    if (approx.length) { S.err = 'Confirm the pin first for: ' + approx.map(names).join(', ') + ' (orange pins are Google\\'s guess from the address).'; return render(); }\n",
 "    if (approx.length && !asPlan) { S.err = 'Confirm the location first for: ' + approx.map(names).join(', ') + ' (no location yet, or an orange pin that is only Google\\'s guess).' + (!S.run || S.run.x_plan ? ' Until then, press \"Save as plan\" so the shop sees the orders.' : ''); return render(); }\n"])
P.append(["x_end_label: S.end.mode === 'last' ?", "x_end_label: S.end.mode === 'last' && !S.route.order.length ? 'Ends at the last delivery' : S.end.mode === 'last' ?"])
P.append(["x_stops: S.route.order.length, x_km:", "x_stops: all.length, x_plan: !!asPlan, x_km:"])
P.append(["x_route_url: routeUrl(),", "x_route_url: asPlan ? false : routeUrl(),"])
P.append(["x_stop_order: JSON.stringify(S.route.order.map(function (id)", "x_stop_order: JSON.stringify(all.map(function (id)"])
P.append(["{ fields: ['x_name', 'x_route_code', 'x_state',", "{ fields: ['x_name', 'x_route_code', 'x_plan', 'x_stop_order', 'x_state',"])
P.append(["        S.msg = 'Saved: ' + r[0].x_name + '. The km are recorded when the run is marked completed.';\n",
 "        S.msg = r[0].x_plan ? 'Saved as a plan: ' + r[0].x_name + '. The shop sees it on the Runs board. Nothing goes to the driver until the locations are confirmed and you press \"Save run\".' : 'Saved: ' + r[0].x_name + '. The km are recorded when the run is marked completed.';\n"])
P.append(["""  function send() {
    S.msg = '';""", """  /* a plan that is not needed any more is cancelled, never deleted */
  function dropPlan() {
    S.msg = ''; S.err = ''; S.busy = true; render();
    rpc('x_delivery_run', 'write', [[S.run.id], { x_state: 'cancel' }]).then(function () { location.href = '/delivery-planner'; }).catch(function (e) { S.busy = false; S.err = e.message; render(); });
  }
  function send() {
    S.msg = '';"""])
P.append(["(r.x_state === 'sent' ? ' · sent' : ' · draft'); };", "(r.x_state === 'sent' ? ' · sent' : r.x_plan ? ' · PLAN' : ' · draft'); };"])
P.append(["""<div class="big">' + r.order.length + ' stops · ' + r.km.toFixed(1) + ' km · ' + dur(r.minutes) + ' driving</div>' +""",
 """<div class="big">' + (r.order.length + (r.nopin || []).length) + ' stops · ' + r.km.toFixed(1) + ' km · ' + dur(r.minutes) + ' driving' + (unsure().length ? ' (estimate)' : '') + '</div>' +"""])
P.append(["""' · the run starts here' : '') + '</span> ' +""", """' · the run starts here' : '') + '</span> ' + (s.pin === 'saved' ? '' : '<span class="tag warn">Location is a guess</span> ') +"""])
P.append(["""      var back = r.legs[r.order.length];
""", """      (r.nopin || []).forEach(function (id, i) { var s = byId(id);
        h += '<div style="margin:6px 0"><span class="num" style="background:#b5651d">' + (r.order.length + i + 1) + '</span><b>' + esc(names(s)) + '</b> <span class="leg">' + esc(members(s.g).map(function (m) { return m.order; }).join(', ')) + '</span> <span class="tag bad">No location yet · placed last, km not counted</span></div>'; });
      var back = r.legs[r.order.length];
"""])
P.append(["(S.run ? 'Save changes' : 'Save run') + '</button> ", "(S.run && !S.run.x_plan ? 'Save changes' : 'Save run') + '</button> ' + (!S.run || S.run.x_plan ? '<button data-a=\"saveplan\"' + (S.busy ? ' disabled' : '') + '>' + (S.run ? 'Save plan changes' : 'Save as plan') + '</button> ' : '') + '"])
P.append(["""    if (S.saved && S.saved.x_route_code) {
      var short""", """    if (S.route && !(S.saved && S.saved.x_route_code)) {
      if (!S.run || S.run.x_plan) { h += '<div class="leg" style="margin-top:8px">A plan shows the shop which orders go out together, even when a location is not confirmed yet. It cannot be sent to the driver. "Save run" turns it into a real run.</div>'; }
      if (S.err) { h += '<div class="err">' + esc(S.err) + '</div>'; } if (S.msg) { h += '<div class="msg">' + esc(S.msg) + '</div>'; }
    }
    if (S.run && S.run.x_plan) { h += '<div style="margin-top:8px">' + (S.dropAsk ? 'Cancel this plan? The orders stay open. <button class="small" data-a="dropyes">Yes, cancel the plan</button><button class="small" data-a="dropno">Keep it</button>' : '<button class="small" data-a="dropplan">Cancel this plan</button>') + '</div>'; }
    if (S.saved && S.saved.x_route_code) {
      var short"""])
P.append(["    else if (a === 'save') { save(); }\n", "    else if (a === 'save') { save(false); }\n    else if (a === 'saveplan') { save(true); }\n    else if (a === 'dropplan') { S.dropAsk = true; render(); }\n    else if (a === 'dropno') { S.dropAsk = false; render(); }\n    else if (a === 'dropyes') { dropPlan(); }\n"])
# ---------- finish / send / complete
F.append(["""for run in records.sudo():
    who = run.x_who or '7'
    day = run.x_date or datetime.date.today()
""", """for run in records.sudo():
    who = run.x_who or '7'
    day = run.x_date or datetime.date.today()
    # 28 Dec 2026 (owner): the order the runs of one day leave in (x_seq, changed on the Runs board); a new run goes last
    if not run.x_seq:
        same = env['x_delivery_run'].sudo().search([('x_date', '=', day), ('id', '!=', run.id), ('x_state', '!=', 'cancel')])
        run.write({'x_seq': max([0] + same.mapped('x_seq')) + 1})
    # a PLAN (locations not all confirmed) only shows the shop what goes out together: no link, no message, no delivery
    # lines and no "To collect" entries until it is saved as a run
    if run.x_plan:
        run.write({'x_name': 'Run %d - Delivery run %s - %s - plan' % (run.id, day.strftime('%d %b %Y'), NAMES.get(who, '')), 'x_date': day, 'x_who': who,
                   'x_run_no': str(run.id), 'x_day_label': day.strftime('%a %d %b'), 'x_date_label': 'RUN %d, %s' % (run.id, day.strftime('%a %d %b')),
                   'x_stops_label': str(run.x_stops or 0), 'x_km_label': '%.1f' % (run.x_km or 0.0)})
        continue
"""])
S.append(["""for run in records.sudo():
    if not run.x_route_code:""", """for run in records.sudo():
    if run.x_plan:
        raise UserError('Run %d is only a plan. Open it in the delivery planner, confirm the locations and press "Save run" first.' % run.id)
    if not run.x_route_code:"""])
C.append(["    elif not run.x_done_by:\n", "    elif run.x_plan:\n        problem = 'This is only a plan. Save it as a run in the delivery planner first.'\n    elif not run.x_done_by:\n"])
V.append(["""string="Run completed" class="btn-primary" invisible="x_state in ('done', 'cancel')"/>""", """string="Run completed" class="btn-primary" invisible="x_state in ('done', 'cancel') or x_plan"/>"""])
V.append(["""    <h1><field name="x_name" readonly="1"/></h1>""", """    <h1><field name="x_name" readonly="1"/></h1>
    <field name="x_plan" invisible="1"/>
    <div class="alert alert-info" role="alert" invisible="not x_plan">Only a plan: not every location is confirmed. Open it in the delivery planner and press "Save run" before the driver goes.</div>"""])
# ---------- Prepare page
M.append(["('x_deliveries_done', '=', False)], order='x_date, id')\"/>", "('x_deliveries_done', '=', False)], order='x_date, x_seq, id')\"/>"])
M.append(["(str(r.x_date or ''), r.id) &lt; (str(runcur[0].x_date or ''), runcur[0].id)", "(str(r.x_date or ''), r.x_seq, r.id) &lt; (str(runcur[0].x_date or ''), runcur[0].x_seq, runcur[0].id)"])
M.append(["""· <t t-out="len(runp[r.id])"/> orders</a></t>""", """· <t t-out="len(runp[r.id])"/> orders<t t-if="r.x_plan"> · plan</t></a></t>"""])
M.append(["""<a class="chip" href="/to-make/board" style="text-decoration:none">By day</a>""", """<a class="chip" href="/to-make/board" style="text-decoration:none">By day</a>
            <a class="chip" href="/to-make/runs" style="text-decoration:none">Runs board</a>"""])
FILES = {'planner': ('delivery/delivery-planner.js', P), 'finish': ('delivery/action_run_finish.py', F), 'send': ('delivery/action_run_send.py', S), 'complete': ('delivery/action_run_complete.py', C), 'form': ('delivery/view_run_form.xml', V), 'prepare': ('make/view_to_make_page.xml', M)}
write = '--write' in sys.argv
ok = True
for k, (p, ed) in FILES.items():
    s = rd(p)
    if write or '--check' in sys.argv:
        for a, b in ed:
            n = s.count(a)
            if n != 1:
                ok = False; print('EDIT', k, n, a[:90].replace('\n', '\\n'))
            s = s.replace(a, b, 1)
        if write and ok: open(os.path.join(B, p), 'w', encoding='utf-8').write(s)
print('edits', ok, {k: len(v[1]) for k, v in FILES.items()})
bundle = {'edits': {k: v[1] for k, v in FILES.items()}, 'board': rd('runs/view_runs_board.xml'), 'icon': __import__('base64').b64encode(open(os.path.join(B, 'runs/runs.png'), 'rb').read()).decode() if os.path.exists(os.path.join(B, 'runs/runs.png')) else ''}
open(os.path.join(B, 'runs/step77_runs.js'), 'w', encoding='utf-8').write('window.RUNS_BUNDLE = ' + json.dumps(bundle, ensure_ascii=True) + ';\n' + rd('runs/step77_core.js'))
