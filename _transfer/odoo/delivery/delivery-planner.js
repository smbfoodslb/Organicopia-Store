/* SMB Foods delivery planner (22 Nov 2026). Runs on smbfoods.odoo.com/delivery-planner for the owner.
   Reads open deliveries from Odoo, lets Google put the stops in the best order (shop -> stops -> shop), several orders for one place become one stop,
   saves the run in Odoo (x_delivery_run). The Google key is read from an Odoo system parameter. */
(function () {
  'use strict';
  var SHOP = { lat: 33.8751011, lng: 35.5589961 };
  var PICKUP_CARRIER = 5, MAX_STOPS = 9, CBASE = -900000000;
  var CTX = { allowed_company_ids: [3, 1] };
  var FINISH = 1400, SEND = 1401, UTIL = 1439;
  var TOPS = {};
  var S = { start: { mode: 'shop', first: null, lat: null, lng: null, pick: false, marker: null }, end: { mode: 'shop', last: null, lat: null, lng: null, pick: false, marker: null }, stops: [], couriers: [], route: null, run: null, key: '', actions: {}, pinFor: null, map: null, line: null, busy: false, readyOnly: (function () { try { return localStorage.getItem('smbReadyOnly') === '1'; } catch (e) { return false; } })(), msg: '', err: '' };
  var el = document.getElementById('planner');

  function rpc(model, method, args, kwargs) {
    kwargs = kwargs || {};
    kwargs.context = Object.assign({}, CTX, kwargs.context || {});
    return fetch('/web/dataset/call_kw', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: model, method: method, args: args || [], kwargs: kwargs } })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.error) { throw new Error((j.error.data && j.error.data.message) || j.error.message || 'Odoo error'); }
      return j.result;
    });
  }
  /* the delivery's scheduled day in Beirut, as Odoo shows it (scheduled_date is stored in UTC) */
  function bday(dt) { if (!dt) { return ''; } try { return new Date(dt.replace(' ', 'T') + 'Z').toLocaleDateString('en-CA', { timeZone: 'Asia/Beirut' }); } catch (e) { return dt.slice(0, 10); } }
  function nice(d) { if (!d) { return ''; } var x = new Date(d + 'T12:00:00Z'); return x.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' }); }
  /* 8 Dec 2026 (owner): staff mark an order Ready on the tablet (sale.order x_ready_at). The stop shows "Ready 10:42";
     "Show ready orders only" hides (and unticks) the orders not marked yet, so a run is built from what is packed now. */
  function readyAt(dt) { try { var d = new Date(dt.replace(' ', 'T') + 'Z'), day = bday(dt); return (day !== today() ? nice(day) + ' ' : '') + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Beirut' }); } catch (e) { return ''; } }
  function hid(s) { return !!S.readyOnly && !s.pick && !s.virtual && !s.inRun && !s.packed; }
  function pickDay() { var el = document.getElementById('day'); return (el && el.value) || (S.run && S.run.x_date) || today(); }
  /* ticked by default when the delivery's date in Odoo is the day chosen at the top, or earlier (late) - owner, 29 Nov 2026 */
  function autoTick(day) { S.stops.forEach(function (s) { if (!s.pick) { s.on = s.dflt && !!s.sched && s.sched <= day; } }); }
  /* 2 Dec 2026 (owner): amounts are shown with a thousands comma, $1,140.27 */
  function money(n) { return Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function dur(min) { return min >= 60 ? Math.floor(min / 60) + ' h ' + ('0' + (min % 60)).slice(-2) + ' min' : min + ' min'; }
  function byId(id) { if (id === -1 || id <= CBASE) { for (var c = 0; c < S.couriers.length; c++) { if (S.couriers[c].id === id) { return S.couriers[c]; } } return id === -1 ? (S.couriers[0] || null) : null; } for (var i = 0; i < S.stops.length; i++) { if (S.stops[i].id === id) { return S.stops[i]; } } return null; }
  /* grouping helpers: a group is the set of stops sharing s.g; its head carries the pin and stands for it on the route */
  function members(g) { return S.stops.filter(function (s) { return s.on && !s.fly && s.g === g; }).sort(function (a, b) { return (a.pin === 'saved' ? 0 : 1) - (b.pin === 'saved' ? 0 : 1); }); }
  function head(s) { var m = members(s.g); return m.length ? m[0] : s; }
  function names(h) { var out = []; (h.virtual ? [h] : members(h.g).length ? members(h.g) : [h]).forEach(function (s) { if (out.indexOf(s.name) < 0) { out.push(s.name); } }); return out.join(' + '); }
  function linked(a, b) { return a.mate && (a.mate === b.partner || a.mate === b.parent) || b.mate && (b.mate === a.partner || b.mate === a.parent); }
  function combine(s, t) { var from = s.g, to = t.g; S.stops.forEach(function (o) { if (o.g === from) { o.g = to; } }); S.route = null; S.saved = null; drawLine(null); S.err = ''; S.msg = s.name + ' and ' + t.name + ' are one stop now.'; render(); }
  function split(s) { var g = s.g, mine = S.stops.filter(function (o) { return o.g === g && o.partner === s.partner; }), rest = S.stops.filter(function (o) { return o.g === g && o.partner !== s.partner; });
    mine.forEach(function (o) { o.g = mine[0].id; }); rest.forEach(function (o) { o.g = rest[0].id; }); S.route = null; S.saved = null; drawLine(null); S.err = ''; S.msg = s.name + ' is a separate stop now.'; render(); }
  function param(n) { var m = new RegExp('[?&]' + n + '=([^&]+)').exec(location.search); return m ? decodeURIComponent(m[1]) : ''; }

  var CSS = 'body{margin:0;font:14px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#17302b;background:#f4f7f6}' +
    '#planner{display:flex;flex-wrap:wrap;min-height:100vh}#side{flex:1 1 430px;max-width:520px;min-width:0;padding:16px;box-sizing:border-box;overflow:auto;max-height:100vh}' +
    '#map{flex:3 1 480px;min-height:60vh;background:#dfe7e5}h1{font-size:20px;margin:0 0 4px;color:#123d36}h2{font-size:15px;margin:18px 0 6px;color:#123d36}' +
    '.sub{color:#5b6f6a;margin:0 0 12px}.row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.row label{flex:1 1 120px;font-size:12px;color:#5b6f6a}' +
    'select,input[type=date]{width:100%;padding:7px;border:1px solid #b9c9c5;border-radius:6px;font:inherit;background:#fff;box-sizing:border-box}' +
    '.dayhead{font-weight:600;color:#123d36;border-bottom:2px solid #123d36;padding:2px 2px 4px;margin:14px 0 8px}' +
    '.grp{border:2px solid #1d6b3f;border-radius:10px;padding:6px 6px 0;margin-bottom:9px;background:#eef6f2}.grphead{font-weight:600;color:#123d36;margin:2px 4px 6px}.nt{white-space:pre-wrap;font-size:12px;border-radius:6px;padding:4px 7px;margin:4px 0}.nt.in{background:#fff4d6;border:1px solid #e0a800;color:#5c4400}.nt.dr{background:#e6f0fb;border:1px solid #6d9bd1;color:#1d3f66}' +
    '.stop{background:#fff;border:1px solid #d5e0dd;border-radius:8px;padding:9px 10px;margin-bottom:7px}.stop.off{opacity:.6}.stop b{color:#123d36}' +
    '.top{display:flex;gap:8px;align-items:flex-start}.top input{margin-top:3px}.grow{flex:1;min-width:0}.addr{color:#5b6f6a;font-size:12.5px}' +
    '.tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:10px;margin:3px 4px 0 0;background:#e6efed;color:#35544e}' +
    '.tag.ok{background:#dcf2e4;color:#1d6b3f}.tag.warn{background:#fdecc8;color:#8a5a00}.tag.bad{background:#fbdcdc;color:#9b1c1c}' +
    'button{font:inherit;border:1px solid #123d36;background:#fff;color:#123d36;border-radius:6px;padding:6px 11px;cursor:pointer}' +
    'button.main{background:#123d36;color:#fff}button.small{padding:2px 8px;font-size:12px;margin:4px 4px 0 0}button:disabled{opacity:.5;cursor:default}' +
    '.box{background:#fff;border:1px solid #d5e0dd;border-radius:8px;padding:10px 12px;margin-top:10px}.big{font-size:17px;font-weight:600;color:#123d36}' +
    '.msg{background:#dcf2e4;border-radius:6px;padding:8px 10px;margin:10px 0;color:#1d6b3f}.err{background:#fbdcdc;border-radius:6px;padding:8px 10px;margin:10px 0;color:#9b1c1c}' +
    '.num{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:50%;background:#123d36;color:#fff;font-size:12px;margin-right:6px}' +
    '.leg{color:#5b6f6a;font-size:12px}a{color:#0b6b5a}.link{word-break:break-all}';

  function load() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    return Promise.all([
      rpc('ir.actions.server', 'run', [[UTIL]], { context: { active_model: 'x_delivery_run' } }),
      Promise.resolve([]),
      rpc('stock.picking', 'search_read', [[['picking_type_code', '=', 'outgoing'], ['state', 'in', ['confirmed', 'assigned', 'waiting']], ['sale_id', '!=', false]]],
        { fields: ['name', 'state', 'sale_id', 'partner_id', 'company_id', 'scheduled_date'], order: 'id' }),
      /* 10 Dec 2026 (owner): couriers come from the Couriers list, one drop-off stop per courier at its contact's map pin */
      rpc('x_courier', 'search_read', [[]], { fields: ['x_name', 'x_partner_id', 'x_collects', 'x_fee'], order: 'x_sequence, id' }).then(function (cs) {
        var pids = cs.filter(function (c) { return c.x_partner_id; }).map(function (c) { return c.x_partner_id[0]; });
        return (pids.length ? rpc('res.partner', 'read', [pids], { fields: ['partner_latitude', 'partner_longitude'] }) : Promise.resolve([])).then(function (ps) {
          var pm = {}; ps.forEach(function (q) { pm[q.id] = q; });
          return cs.map(function (c) { var q = c.x_partner_id ? pm[c.x_partner_id[0]] : null, has = !!(q && (q.partner_latitude || q.partner_longitude));
            return { id: CBASE - c.id, cid: c.id, virtual: true, cname: c.x_name || 'Courier', name: (c.x_name || 'Courier') + ' drop-off', collects: !!c.x_collects, fee: c.x_fee || 0, order: '', lat: has ? q.partner_latitude : null, lng: has ? q.partner_longitude : null, pin: 'saved', on: true }; });
        });
      }),
      rpc('x_delivery_run', 'search_read', [[['x_state', 'in', ['draft', 'sent']]]], { fields: ['x_name', 'x_date', 'x_who', 'x_vehicle', 'x_stop_order', 'x_state', 'x_route_code', 'x_km', 'x_minutes', 'x_stops', 'x_note', 'x_end', 'x_end_lat', 'x_end_lng', 'x_start', 'x_start_lat', 'x_start_lng', 'x_plan'], order: 'id desc' })
    ]).then(function (r) {
      S.key = (r[0] && r[0].infos && r[0].infos.key) || '';
      S.runs = r[4];
      S.couriers = r[3];
      var picks = r[2], runId = parseInt(param('run'), 10) || 0;
      S.run = S.runs.filter(function (x) { return x.id === runId; })[0] || null;
      var inRun = {};
      S.runs.forEach(function (x) { try { JSON.parse(x.x_stop_order || '[]').forEach(function (p) { inRun[p.picking] = x; (p.orders || []).concat(p.group || []).forEach(function (q) { inRun[q.picking] = x; }); }); } catch (e) { } });
      var saved = [], savedGroup = {};
      if (S.run) { try { JSON.parse(S.run.x_stop_order || '[]').forEach(function (p) { saved.push(p.picking); savedGroup[p.picking] = p.picking; (p.orders || []).forEach(function (q) { saved.push(q.picking); }); (p.group || []).forEach(function (q) { saved.push(q.picking); savedGroup[q.picking] = p.picking; }); }); } catch (e) { } }
      if (S.run && S.run.x_end) { S.end.mode = S.run.x_end; if (S.run.x_end === 'other') { S.end.lat = S.run.x_end_lat; S.end.lng = S.run.x_end_lng; } if (S.run.x_end === 'last' && saved.length) { try { var so = JSON.parse(S.run.x_stop_order || '[]'); S.end.last = so[so.length - 1].picking; } catch (e) { } } }
      /* where the run starts (owner, 30 Nov 2026): at the shop, at a first delivery and then the shop, or at another place */
      if (S.run && S.run.x_start) { S.start.mode = S.run.x_start; if (S.run.x_start === 'other') { S.start.lat = S.run.x_start_lat; S.start.lng = S.run.x_start_lng; } if (S.run.x_start === 'first') { try { S.start.first = JSON.parse(S.run.x_stop_order || '[]')[0].picking; } catch (e) { S.start.mode = 'shop'; } } }
      if (!picks.length) { return []; }
      return rpc('sale.order', 'read', [picks.map(function (p) { return p.sale_id[0]; })], { fields: ['name', 'carrier_id', 'invoice_status', 'amount_total', 'website_id', 'x_delivered_by', 'pricelist_id', 'x_courier_handed', 'x_courier_id', 'x_collect', 'x_amount_open', 'x_collect_amount', 'x_ready_at', 'x_internal_note', 'x_driver_note'] }).then(function (orders) {
        var om = {}; orders.forEach(function (o) { om[o.id] = o; });
        picks = picks.filter(function (p) { var o = om[p.sale_id[0]]; return o && !(o.carrier_id && o.carrier_id[0] === PICKUP_CARRIER) && o.x_delivered_by !== 'courier_pickup' && o.x_delivered_by !== 'pickup' && !(o.x_delivered_by === 'courier' && o.x_courier_handed) && p.partner_id; });
        /* One order = one delivery for the driver, even when Odoo prepares it from two warehouses (two transfers).
           The first transfer carries the card; the others ride along and are saved with the stop (owner, 24 Nov 2026). */
        var firstOf = {}, extra = {};
        picks = picks.filter(function (p) { var k = p.sale_id[0]; if (firstOf[k] == null) { firstOf[k] = p.id; extra[p.id] = []; return true; } extra[firstOf[k]].push(p); return false; });
        var pids = picks.map(function (p) { return p.partner_id[0]; });
        return rpc('res.partner', 'read', [pids], { fields: ['name', 'commercial_company_name', 'street', 'street2', 'city', 'state_id', 'phone', 'partner_latitude', 'partner_longitude', 'x_map_link', 'parent_id', 'x_delivers_with', 'x_delivery_short'] }).then(function (ps0) {
          /* the customers above the delivery addresses, for their delivery-name settings (owner, 25 Nov 2026) */
          var tops = []; ps0.forEach(function (p) { if (p.parent_id && tops.indexOf(p.parent_id[0]) < 0) { tops.push(p.parent_id[0]); } });
          return (tops.length ? rpc('res.partner', 'read', [tops], { fields: ['name', 'x_delivery_short', 'x_delivery_own_name'] }) : Promise.resolve([])).then(function (ts) { TOPS = {}; ts.forEach(function (t) { TOPS[t.id] = t; }); return ps0; });
        }).then(function (ps) {
          var pm = {}; ps.forEach(function (p) { pm[p.id] = p; });
          S.stops = picks.map(function (p) {
            var o = om[p.sale_id[0]], c = pm[p.partner_id[0]], more = extra[p.id] || [];
            var other = inRun[p.id] || more.map(function (q) { return inRun[q.id]; }).filter(Boolean)[0];
            var allReady = p.state === 'assigned' && more.every(function (q) { return q.state === 'assigned'; });
            var has = !!(c.partner_latitude || c.partner_longitude);
            var mine = saved.indexOf(p.id) >= 0 || more.some(function (q) { return saved.indexOf(q.id) >= 0; });
            return {
              id: p.id, picking: p.name, more: more.map(function (q) { return { id: q.id, name: q.name }; }), order: o.name, sale: o.id, fly: o.x_delivered_by === 'courier' ? (o.x_courier_id && courier(o.x_courier_id[0]) ? o.x_courier_id[0] : (S.couriers[0] ? S.couriers[0].cid : 0)) : 0, retail: !!(o.pricelist_id && o.pricelist_id[0] === 27),
              collect: o.x_collect || ((o.pricelist_id && o.pricelist_id[0] === 27) ? 'collect' : 'account'), due: o.invoice_status === 'invoiced' ? o.x_amount_open : o.amount_total, custom: o.x_collect_amount || 0, inote: o.x_internal_note || '', dnote: o.x_driver_note || '', total: o.amount_total, partner: c.id, parent: c.parent_id ? c.parent_id[0] : 0, mate: c.x_delivers_with ? c.x_delivers_with[0] : 0, g: p.id,
              /* a delivery address is shown with its customer: "Balance Food Center, Harouf" - three customers can each
                 have an address called "Harouf" (owner, 24 Nov 2026) */
              /* 25 Nov 2026: the customer's "Short name for deliveries" replaces its full name here ("Balance Center, Harouf"),
                 and a customer ticked "Delivery addresses carry their own name" shows the address name alone ("Grab N' Go Bliss"). */
              name: (function () { var own = c.name || '', t = c.parent_id ? TOPS[c.parent_id[0]] : null;
                if (!t) { return c.x_delivery_short || own || c.commercial_company_name || ''; }
                var top = t.x_delivery_short || t.name || ''; if (!own) { return top; } if (t.x_delivery_own_name) { return own; }
                return top && own.toLowerCase().indexOf(top.toLowerCase()) < 0 ? top + ', ' + own : own; })(), phone: c.phone || '',
              addr: [c.street, c.street2, c.city, c.state_id && c.state_id[1]].filter(Boolean).join(', '),
              town: [c.city, c.state_id && c.state_id[1].replace(/\s*\([A-Z]+\)$/, '')].filter(Boolean).join(', '), hasTown: !!c.city,
              link: c.x_map_link || '', company: p.company_id ? p.company_id[1] : '', site: o.website_id ? o.website_id[1] : '',
              ready: allReady, packed: o.x_ready_at || '', invoiced: o.invoice_status === 'invoiced',
              lat: has ? c.partner_latitude : null, lng: has ? c.partner_longitude : null, pin: has ? 'saved' : 'none',
              other: other && (!S.run || other.id !== S.run.id) ? 'Run ' + other.id : '',
              sched: bday(p.scheduled_date), dflt: allReady && o.invoice_status === 'invoiced' && !other,
              on: S.run ? mine : (allReady && o.invoice_status === 'invoiced' && !other && !!bday(p.scheduled_date) && bday(p.scheduled_date) <= today())
            };
          });
          /* One stop for several orders (owner, 23 Nov 2026). Same delivery contact = always one stop (two companies' invoices).
             Contacts linked with "Delivers with" = one stop by default, can be split. A saved run keeps the grouping it was saved with. */
          var first = {};
          S.stops.forEach(function (s) { if (first[s.partner] == null) { first[s.partner] = s.id; } s.g = first[s.partner]; });
          if (S.run && saved.length) {
            S.stops.forEach(function (s) { if (savedGroup[s.id] != null && byId(savedGroup[s.id])) { var to = byId(savedGroup[s.id]).g; S.stops.forEach(function (o) { if (o.partner === s.partner) { o.g = to; } }); } });
            /* 3 Dec 2026 (owner): an order that was not in the saved run joins the stop of the contact it "delivers with", as on a
               new run, so adding it later does not make a second stop at the same door. Stops saved with the run keep their
               grouping (a split made on purpose stays). */
            S.stops.forEach(function (a) { if (savedGroup[a.id] != null || a.fly) { return; }
              S.stops.forEach(function (b) { if (a.g !== b.g && !b.fly && (a.mate === b.partner || b.mate === a.partner)) { var from = a.g, to = b.g; S.stops.forEach(function (o) { if (o.g === from && savedGroup[o.id] == null) { o.g = to; } }); } }); });
          } else {
            S.stops.forEach(function (a) { S.stops.forEach(function (b) { if (a.g !== b.g && !a.fly && !b.fly && (a.mate === b.partner || b.mate === a.partner)) { var from = b.g; S.stops.forEach(function (o) { if (o.g === from) { o.g = a.g; } }); } }); });
          }
          /* 4 Dec 2026 (owner): the list is in order of the delivery's scheduled date - late ones first, then day by day, a
             delivery with no date last; within a day by customer name. A saved run keeps its own stops on top, in the order they
             were saved; the deliveries that are not in it follow by date. */
          var byDate = function (a, b) { var x = a.sched || '9999', y = b.sched || '9999'; return x < y ? -1 : x > y ? 1 : ((a.name || '').localeCompare(b.name || '') || a.id - b.id); };
          S.stops.forEach(function (s) { s.inRun = !!(S.run && saved.indexOf(s.id) >= 0); });
          S.stops.sort(function (a, b) { var x = saved.indexOf(a.id), y = saved.indexOf(b.id); if (S.run && (x >= 0 || y >= 0)) { return (x < 0 ? 9999 : x) - (y < 0 ? 9999 : y); } return byDate(a, b); });
        });
      });
    });
  }

  /* Pick-up stop (owner, 1 Dec 2026): a stop at a customer with no delivery, e.g. to collect returned goods. It has no
     transfer: its id is minus the contact's id, and it is saved in the stop order with "pickup" (the contact) and "note". */
  var PF = ['name', 'commercial_company_name', 'street', 'street2', 'city', 'state_id', 'phone', 'partner_latitude', 'partner_longitude', 'x_map_link', 'parent_id', 'x_delivery_short'];
  function pickStop(c, note, on, pay, get) {
    var has = !!(c.partner_latitude || c.partner_longitude), nm = c.x_delivery_short || c.name || c.commercial_company_name || '';
    if (c.parent_id && c.name && c.parent_id[1] && c.name.toLowerCase().indexOf(c.parent_id[1].toLowerCase()) < 0) { nm = c.parent_id[1] + ', ' + c.name; }
    /* 4 Dec 2026 (owner): a pick-up can carry an amount the driver pays there, out of the cash he collected (s.pay) */
    return { id: -c.id, pick: true, note: note || 'Pick up or returns', pay: pay > 0 ? Math.round(pay * 100) / 100 : 0, get: get > 0 ? Math.round(get * 100) / 100 : 0, picking: 'Pick-up', more: [], order: 'Pick-up', sale: 0, fly: false, retail: false, collect: 'account', due: 0, custom: 0, total: 0,
      partner: c.id, parent: c.parent_id ? c.parent_id[0] : 0, mate: 0, g: -c.id, name: nm, phone: c.phone || '',
      addr: [c.street, c.street2, c.city, c.state_id && c.state_id[1]].filter(Boolean).join(', '),
      town: [c.city, c.state_id && c.state_id[1].replace(/\s*\([A-Z]+\)$/, '')].filter(Boolean).join(', '), hasTown: !!c.city, link: c.x_map_link || '', company: '', site: '',
      ready: true, invoiced: true, lat: has ? c.partner_latitude : null, lng: has ? c.partner_longitude : null, pin: has ? 'saved' : 'none', other: '', sched: '', dflt: false, on: on !== false };
  }
  function loadPickups() {
    var want = [];
    if (S.run) { try { JSON.parse(S.run.x_stop_order || '[]').forEach(function (p, i) { if (p.pickup) { want.push({ id: p.pickup, note: p.note, pay: parseFloat(p.pay) || 0, get: parseFloat(p.get) || 0, at: i }); } }); } catch (e) { } }
    if (!want.length) { return Promise.resolve(); }
    return rpc('res.partner', 'read', [want.map(function (w) { return w.id; })], { fields: PF }).then(function (ps) {
      want.forEach(function (w) { var c = ps.filter(function (p) { return p.id === w.id; })[0]; if (c && !byId(-c.id)) { S.stops.splice(Math.min(w.at, S.stops.length), 0, pickStop(c, w.note, true, w.pay, w.get)); } });
    });
  }
  function pickSearch() {
    var q = (document.getElementById('pickq') || {}).value || ''; q = q.trim();
    S.msg = ''; S.err = '';
    if (q.length < 2) { S.err = 'Type at least two letters of the customer\'s name.'; return render(); }
    rpc('res.partner', 'search_read', [[['name', 'ilike', q], ['type', 'in', ['contact', 'delivery']]]], { fields: ['display_name', 'city'], limit: 12, order: 'name' }).then(function (r) {
      S.pickq = q; S.pickRes = r; if (!r.length) { S.err = 'No contact found for "' + q + '".'; } render();
    }).catch(function (e) { S.err = 'Search failed: ' + e.message; render(); });
  }
  function pickAdd(pid) {
    if (pid === 1) { S.err = 'That contact cannot be a pick-up stop.'; return render(); }
    if (byId(-pid)) { S.err = 'That pick-up stop is already in the list.'; return render(); }
    rpc('res.partner', 'read', [[pid]], { fields: PF }).then(function (ps) {
      var st = pickStop(ps[0], '', true); S.stops.unshift(st); S.pickRes = null; S.pickq = ''; S.route = null; S.saved = null;
      S.msg = 'Pick-up stop added: ' + st.name + '.';
      var done = function () { drawLine(null); render(); };
      if (st.lat == null && st.addr && S.map && window.google) { geocodeMissing().then(done); } else { done(); }
    }).catch(function (e) { S.err = 'Not added: ' + e.message; render(); });
  }

  function loadMaps() {
    return new Promise(function (resolve, reject) {
      if (!/^AIza/.test(S.key)) { reject(new Error('The Google Maps key is not set in Odoo yet.')); return; }
      window.__plannerMaps = resolve;
      window.gm_authFailure = function () { S.err = 'Google refused the key for this page. Check the key and its website restriction.'; render(); };
      var s = document.createElement('script');
      s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(S.key) + '&libraries=geometry&loading=async&callback=__plannerMaps';
      s.onerror = function () { reject(new Error('Google Maps could not be loaded.')); };
      document.head.appendChild(s);
    });
  }

  function marker(s) {
    if (s.marker) { s.marker.setMap(null); s.marker = null; }
    if (s.lat == null || !S.map || s.fly) { return; }
    if (!s.virtual && s.on && head(s) !== s) { return; }
    var n = S.route ? S.route.order.indexOf(s.id) + 1 : 0;
    s.marker = new google.maps.Marker({
      map: S.map, position: { lat: s.lat, lng: s.lng }, draggable: true, title: names(s) + (s.virtual ? '' : ' - ' + (s.on ? members(s.g) : [s]).map(function (m) { return m.order; }).join(', ')),
      label: n ? { text: String(n), color: '#fff', fontWeight: '600' } : (s.virtual ? { text: (s.cname || 'C').charAt(0).toUpperCase(), color: '#fff', fontWeight: '700' } : null), opacity: s.on ? 1 : 0.45,
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: s.virtual ? '#c0392b' : s.pin === 'saved' ? '#123d36' : '#e08a00', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 }
    });
    if (s.virtual) { s.marker.setDraggable(false); return; }
    s.marker.addListener('dragend', function (e) { askPin(s, e.latLng.lat(), e.latLng.lng()); });
  }
  /* 21 Dec 2026 (owner): a pin dragged on the map is not saved at once (one was moved by accident while moving the map).
     The page asks first: "Move pin" saves the new place, "Put it back" returns the pin to where it was. */
  function undoPin() { var m = S.pinMove, s = m ? byId(m.id) : null; S.pinMove = null; if (s && s.marker && s.lat != null) { s.marker.setPosition({ lat: s.lat, lng: s.lng }); } }
  function askPin(s, lat, lng) { if (S.pinMove && S.pinMove.id !== s.id) { undoPin(); } S.pinMove = { id: s.id, lat: lat, lng: lng }; S.msg = ''; S.err = ''; render(); }
  function setPin(s, lat, lng) {
    S.stops.forEach(function (o) { if (o.partner === s.partner) { o.lat = lat; o.lng = lng; o.pin = 'saved'; } }); S.stops.forEach(marker);
    S.pinFor = null; S.route = null; drawLine(null); S.err = '';
    S.msg = 'Pin saved for ' + s.name + '.'; render();
    /* the pin is saved on this contact only; other names combined into the stop keep their own */
    rpc('ir.actions.server', 'run', [[UTIL]], { context: { active_model: 'x_delivery_run', planner_pin: { partner: s.partner, lat: lat, lng: lng } } }).catch(function (e) { S.err = 'The pin could not be saved: ' + e.message; render(); });
  }
  /* Google's guess for a contact without a saved pin. The street alone can match the same street name in another
     town ("Mar Elias Street" in Beit El Chaar was placed in Beirut, 30 km off), so the town is looked up first: the
     address is then searched around it, and a result more than 3 km from the town is replaced by the town itself
     (owner, 25 Nov 2026). Still only a guess: orange, to be confirmed. */
  function km(a, b) {
    var R = Math.PI / 180, x = (b.lng - a.lng) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R;
    return Math.sqrt(x * x + y * y) * 6371;
  }
  function geocodeMissing() {
    var g = new google.maps.Geocoder(), todo = S.stops.filter(function (s) { return s.lat == null && s.addr; });
    function first(req) { return g.geocode(req).then(function (r) { return (r.results && r.results[0]) || null; }).catch(function () { return null; }); }
    function at(res) { var l = res.geometry.location; return { lat: l.lat(), lng: l.lng() }; }
    return todo.reduce(function (p, s) {
      return p.then(function () {
        return (s.hasTown ? first({ address: s.town + ', Lebanon', region: 'LB' }) : Promise.resolve(null)).then(function (town) {
          var req = { address: s.addr + ', Lebanon', region: 'LB' };
          if (town && town.geometry.viewport) { req.bounds = town.geometry.viewport; }
          return first(req).then(function (full) {
            var t = town ? at(town) : null, f = full ? at(full) : null;
            var use = f && t && km(f, t) > 3 ? t : (f || t);
            if (use) { s.lat = use.lat; s.lng = use.lng; s.pin = 'approx'; }
          });
        });
      });
    }, Promise.resolve());
  }
  function fit() {
    var b = new google.maps.LatLngBounds(); b.extend(SHOP);
    S.stops.forEach(function (s) { if (s.lat != null) { b.extend({ lat: s.lat, lng: s.lng }); } });
    S.map.fitBounds(b, 60);
  }
  function drawLine(encoded) {
    (S.line || []).forEach(function (l) { l.setMap(null); }); S.line = null;
    if (encoded) { S.line = [].concat(encoded).filter(Boolean).map(function (e) { return new google.maps.Polyline({ map: S.map, path: google.maps.geometry.encoding.decodePath(e), strokeColor: '#3fa06f', strokeWeight: 5, strokeOpacity: 0.85 }); }); }
    S.stops.forEach(marker); S.couriers.forEach(function (c) { c.on = flyOrders(c.cid).length > 0; marker(c); });
  }
  function flyOrders(cid) { return S.stops.filter(function (s) { return s.on && s.fly && (cid == null || s.fly === cid); }); }
  function courier(cid) { for (var i = 0; i < S.couriers.length; i++) { if (S.couriers[i].cid === cid) { return S.couriers[i]; } } return null; }
  function dropCouriers() { return S.couriers.filter(function (c) { return c.lat != null; }); }
  function setFly(s, cid) {
    var c = cid ? courier(cid) : null;
    S.msg = ''; S.err = '';
    if (cid && !c) { return; }
    rpc('sale.order', 'write', [[s.sale], { x_delivered_by: c ? 'courier' : 'own', x_courier_id: c ? c.cid : false, x_courier_collects: !!(c && c.collects && s.retail), x_courier_fee: c ? c.fee : 0 }]).then(function () {
      s.fly = c ? c.cid : 0; S.route = null; S.saved = null; drawLine(null);
      S.msg = s.order + (c ? ' goes with ' + c.cname + '.' : ' goes with our driver.'); render();
    }).catch(function (e) { S.err = 'Not changed: ' + e.message; render(); });
  }

  function handed(s) {
    S.msg = ''; S.err = '';
    rpc('sale.order', 'write', [[s.sale], { x_courier_handed: today() }]).then(function () {
      if (s.marker) { s.marker.setMap(null); }
      S.stops = S.stops.filter(function (o) { return o.id !== s.id; }); S.route = null; S.saved = null; drawLine(null);
      S.msg = s.order + ' is with the courier. It is off the planner and stays in the Courier orders list.'; render();
    }).catch(function (e) { S.err = 'Not changed: ' + e.message; render(); });
  }

  function payTag(s) {
    if (s.collect === 'account') { return '<span class="tag">On account</span>'; }
    if (s.collect === 'whish') { return (s.invoiced && s.due < 0.005) ? '<span class="tag ok">Paid</span>' : '<span class="tag warn">Whish $' + money(s.custom > 0.005 ? s.custom : s.due) + '</span>'; }
    if (s.custom > 0.005) { return '<span class="tag bad">Collect $' + money(s.custom) + ' (other amount)</span>'; }
    if (s.invoiced && s.due < 0.005) { return '<span class="tag ok">Paid</span>'; }
    return '<span class="tag bad">Collect $' + money(s.due) + '</span>';
  }
  // another amount to collect than the invoice (0 or empty = back to the invoice amount) - owner, 24 Nov 2026
  function setAmount(s, value) {
    var v = Math.round((parseFloat(value) || 0) * 100) / 100; if (v < 0) { v = 0; }
    S.msg = ''; S.err = '';
    rpc('sale.order', 'write', [[s.sale], { x_collect_amount: v }]).then(function () { s.custom = v; S.amt = null; S.saved = null; S.msg = s.order + (v ? ': the driver collects $' + money(v) + '.' : ': the driver collects the invoice amount.'); render(); })
      .catch(function (e) { S.err = 'Not changed: ' + e.message; render(); });
  }
  function setCollect(s, mode) {
    S.msg = ''; S.err = '';
    rpc('sale.order', 'write', [[s.sale], { x_collect: mode }]).then(function () { s.collect = mode; S.saved = null; S.msg = s.order + (mode === 'collect' ? ': the driver collects.' : mode === 'whish' ? ': pays by Whish, nothing to collect.' : ': on account, nothing to collect.'); render(); })
      .catch(function (e) { S.err = 'Not changed: ' + e.message; render(); });
  }

  function core(origin, ids, optimize) {
    var pt = function (p) { return { location: { latLng: { latitude: p.lat, longitude: p.lng } } }; };
    var mid = ids.slice(), dest = endPoint(ids), lastId = S.end.mode === 'last' ? mid.pop() : null;
    optimize = !!optimize && mid.length > 1;
    var body = { origin: pt(origin), destination: pt(dest), intermediates: mid.map(function (id) { return pt(byId(id)); }), travelMode: 'DRIVE', optimizeWaypointOrder: optimize };
    return fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': S.key, 'X-Goog-FieldMask': 'routes.optimizedIntermediateWaypointIndex,routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.routes || !j.routes[0]) { throw new Error((j.error && j.error.message) || 'Google returned no route for these stops.'); }
      var rt = j.routes[0], idx = optimize && rt.optimizedIntermediateWaypointIndex && rt.optimizedIntermediateWaypointIndex[0] >= 0 ? rt.optimizedIntermediateWaypointIndex : mid.map(function (x, i) { return i; });
      return {
        order: idx.map(function (i) { return mid[i]; }).concat(lastId === null ? [] : [lastId]), km: (rt.distanceMeters || 0) / 1000, minutes: Math.round(parseInt(rt.duration || '0', 10) / 60), line: rt.polyline && rt.polyline.encodedPolyline,
        legs: (rt.legs || []).map(function (l) { return { km: (l.distanceMeters || 0) / 1000, minutes: Math.round(parseInt(l.duration || '0', 10) / 60) }; })
      };
    });
  }
  /* Start at a first delivery: that stop -> the shop (fixed second point, the rest is loaded there) -> the other stops in the best order.
     Two requests, so Google cannot move the shop to another place in the order. */
  function compute(ids, optimize) {
    if (S.start.mode === 'other') { return core({ lat: S.start.lat, lng: S.start.lng }, ids, optimize); }
    if (S.start.mode !== 'first') { return core(SHOP, ids, optimize); }
    var first = ids[0], rest = ids.slice(1);
    var keep = S.end, a, hop;
    S.end = { mode: 'other', lat: SHOP.lat, lng: SHOP.lng };
    try { a = core(byId(first), [], false); } finally { S.end = keep; }
    return a.then(function (A) {
      hop = A.legs[0] || { km: A.km, minutes: A.minutes }; hop.line = A.line;
      return (rest.length || S.end.mode === 'other') ? core(SHOP, rest, optimize) : { order: [], km: 0, minutes: 0, line: null, legs: [] };
    }).then(function (B) {
      return { order: [first].concat(B.order), km: hop.km + B.km, minutes: hop.minutes + B.minutes, line: [hop.line, B.line], legs: [null].concat(B.legs), hop: hop };
    });
  }
  function startPoint() {
    if (S.start.mode === 'first' && S.route && S.route.order.length) { return byId(S.route.order[0]); }
    if (S.start.mode === 'other' && S.start.lat != null) { return { lat: S.start.lat, lng: S.start.lng }; }
    return SHOP;
  }
  function startMarker() {
    if (S.start.marker) { S.start.marker.setMap(null); S.start.marker = null; }
    if (S.start.mode !== 'other' || S.start.lat == null || !S.map) { return; }
    S.start.marker = new google.maps.Marker({ map: S.map, position: { lat: S.start.lat, lng: S.start.lng }, title: 'Run starts here', label: { text: 'A', color: '#fff', fontWeight: '700' },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: '#a05a3f', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
  }
  function endPoint(ids) {
    if (S.start.mode === 'first') { ids = ids.filter(function (id) { return id !== S.start.first; }); }
    if (S.end.mode === 'last' && ids.length) { return byId(ids[ids.length - 1]); }
    if (S.end.mode === 'other' && S.end.lat != null) { return { lat: S.end.lat, lng: S.end.lng }; }
    return SHOP;
  }
  function endMarker() {
    if (S.end.marker) { S.end.marker.setMap(null); S.end.marker = null; }
    if (S.end.mode !== 'other' || S.end.lat == null || !S.map) { return; }
    S.end.marker = new google.maps.Marker({ map: S.map, position: { lat: S.end.lat, lng: S.end.lng }, title: 'Run ends here', label: { text: 'E', color: '#fff', fontWeight: '700' },
      icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: '#6b3fa0', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } });
  }
  function far(s) { var a = s.lat - SHOP.lat, b = s.lng - SHOP.lng; return a * a + b * b; }
  function ticked() { return S.stops.filter(function (s) { return s.on; }); }
  function chosen() { var own = S.stops.filter(function (s) { return s.on && !s.fly && head(s) === s; }); return own.concat(S.couriers.filter(function (c) { return flyOrders(c.cid).length > 0; })); }
  function plan(keepOrder) {
    var list = chosen(), missing = list.filter(function (s) { return s.lat == null; });
    S.msg = ''; S.err = '';
    if (!list.length) { S.err = 'Tick at least one stop.'; return render(); }
    if (missing.length && missing[0].virtual) { S.err = missing[0].cname + ' has no map location. In Deliveries, Couriers, link a contact that has a map pin to this courier.'; return render(); }
    /* 28 Dec 2026 (owner): a run can be saved as a PLAN while customers still have to confirm their location. Stops with no
       location at all are left out of the route and kept at the end of the list; "Save run" still wants every location. */
    var noPin = missing.map(function (s) { return s.id; }); list = list.filter(function (s) { return s.lat != null; });
    if (!list.length) { S.restore = null; S.best = null; S.route = { order: [], legs: [], km: 0, minutes: 0, nopin: noPin }; S.saved = null; drawLine(null); return render(); }
    if (list.length > MAX_STOPS) { S.err = 'A run can hold ' + MAX_STOPS + ' stops (the limit of one Google Maps link). Untick ' + (list.length - MAX_STOPS) + ' and plan them as a second run.'; return render(); }
    if (S.end.mode === 'other' && S.end.lat == null) { S.err = 'Set where the run ends: press "Set end point", then click the place on the map.'; return render(); }
    if (S.start.mode === 'other' && S.start.lat == null) { S.err = 'Set where the run starts: press "Set start point", then click the place on the map.'; return render(); }
    if (S.start.mode === 'first' && !list.some(function (s) { return s.id === S.start.first; })) { S.err = 'Choose the first delivery under "Run starts".'; return render(); }
    var ids = keepOrder && S.restore ? S.restore.slice() : keepOrder && S.route ? S.route.order.slice() : list.map(function (s) { return s.id; });
    S.restore = null;
    ids = ids.filter(function (id) { return noPin.indexOf(id) < 0; });
    if (S.end.mode === 'last') {
      if (keepOrder) { S.end.last = ids[ids.length - 1]; }
      else {
        if (ids.indexOf(S.end.last) < 0 || (S.start.mode === 'first' && S.end.last === S.start.first && list.length > 1)) { S.end.last = list.filter(function (s) { return S.start.mode !== 'first' || s.id !== S.start.first || list.length === 1; }).sort(function (a, b) { return far(b) - far(a); })[0].id; }
        ids.splice(ids.indexOf(S.end.last), 1); ids.push(S.end.last);
      }
    }
    if (S.start.mode === 'first' && !keepOrder) { ids.splice(ids.indexOf(S.start.first), 1); ids.unshift(S.start.first); }
    S.busy = true; render();
    var base = keepOrder ? Promise.resolve(S.route && S.route.base) : compute(ids, false);
    base.then(function (b) {
      return (keepOrder ? compute(ids, false) : (ids.length > 1 ? compute(ids, true) : Promise.resolve(b))).then(function (rt) {
        rt.base = keepOrder ? b : { km: b.km, minutes: b.minutes }; rt.manual = !!keepOrder; if (!keepOrder) { S.best = { km: rt.km, minutes: rt.minutes }; } rt.nopin = noPin; S.route = rt; S.saved = null; S.busy = false; drawLine(rt.line); render();
      });
    }).catch(function (e) { S.busy = false; S.err = 'Route not calculated: ' + e.message; render(); });
  }
  function move(id, d) {
    var o = S.route.order, i = o.indexOf(id), j = i + d;
    if (j < 0 || j >= o.length) { return; }
    o.splice(i, 1); o.splice(j, 0, id); plan(true);
  }
  function routeUrl() {
    var p = function (s) { return s.lat.toFixed(6) + ',' + s.lng.toFixed(6); };
    var first = S.start.mode === 'first', rest = first ? S.route.order.slice(1) : S.route.order;
    var way = (S.end.mode === 'last' ? rest.slice(0, -1) : rest).map(byId);
    if (first && (rest.length || S.end.mode === 'other')) { way.unshift(SHOP); }
    return 'https://www.google.com/maps/dir/?api=1&origin=' + p(startPoint()) + '&destination=' + p(endPoint(S.route.order)) + '&travelmode=driving' + (way.length ? '&waypoints=' + encodeURIComponent(way.map(p).join('|')) : '');
  }
  function runAction(name, id) {
    return rpc('ir.actions.server', 'run', [[name]], { context: { active_model: 'x_delivery_run', active_id: id, active_ids: [id] } });
  }
  function unsure() { return S.route.order.concat(S.route.nopin || []).map(byId).filter(function (s) { return s.pin !== 'saved'; }); }
  function save(asPlan) {
    var all = S.route.order.concat(S.route.nopin || []);
    var who = document.getElementById('who').value, veh = document.getElementById('veh').value, day = document.getElementById('day').value;
    var approx = unsure();
    S.msg = ''; S.err = '';
    if (approx.length && !asPlan) { S.err = 'Confirm the location first for: ' + approx.map(names).join(', ') + ' (no location yet, or an orange pin that is only Google\'s guess).' + (!S.run || S.run.x_plan ? ' Until then, press "Save as plan" so the shop sees the orders.' : ''); return render(); }
    var vals = {
      x_start: S.start.mode, x_start_lat: startPoint().lat, x_start_lng: startPoint().lng,
      x_start_label: S.start.mode === 'first' ? 'Starts at the first delivery, then the shop: ' + names(byId(S.route.order[0])) : S.start.mode === 'other' ? 'Starts at another location' : 'At the shop',
      x_end: S.end.mode, x_end_lat: endPoint(S.route.order).lat, x_end_lng: endPoint(S.route.order).lng,
      x_end_label: S.end.mode === 'last' && !S.route.order.length ? 'Ends at the last delivery' : S.end.mode === 'last' ? 'Ends at the last delivery: ' + names(byId(S.route.order[S.route.order.length - 1])) : S.end.mode === 'other' ? 'Ends at another location' : 'Back at the shop',
      x_date: day, x_who: who, x_vehicle: veh, x_stops: all.length, x_plan: !!asPlan, x_km: Math.round(S.route.km * 10) / 10, x_minutes: S.route.minutes, x_route_url: asPlan ? false : routeUrl(),
      x_stop_order: JSON.stringify(all.map(function (id) { var s = byId(id); return s.virtual ? { picking: s.id, courier: s.cid, name: s.name, lat: s.lat, lng: s.lng, orders: [].concat.apply([], flyOrders(s.cid).map(function (f) { return [{ picking: f.id, ref: f.picking, order: f.order, name: f.name }].concat((f.more || []).map(function (q) { return { picking: q.id, ref: q.name, order: f.order, name: f.name }; })); })) } : { picking: s.id, ref: s.picking, order: s.order, name: s.name, lat: s.lat, lng: s.lng, group: (s.more || []).map(function (q) { return { picking: q.id, ref: q.name, order: s.order, name: s.name }; }).concat([].concat.apply([], members(s.g).filter(function (m) { return m !== s; }).map(function (m) { return [{ picking: m.id, ref: m.picking, order: m.order, name: m.name }].concat((m.more || []).map(function (q) { return { picking: q.id, ref: q.name, order: m.order, name: m.name }; })); }))) }; }))
    };
    var so = JSON.parse(vals.x_stop_order); so.forEach(function (o) { var st = byId(o.picking); if (st && st.pick) { o.pickup = st.partner; o.note = (st.note || '').trim() || 'Pick up or returns'; if (st.pay > 0.005) { o.pay = st.pay; } if (st.get > 0.005) { o.get = st.get; } } }); vals.x_stop_order = JSON.stringify(so);
    S.busy = true; render();
    var p = S.run ? rpc('x_delivery_run', 'write', [[S.run.id], vals]).then(function () { return S.run.id; }) : rpc('x_delivery_run', 'create', [Object.assign({ x_state: 'draft', x_name: 'Delivery run' }, vals)]);
    p.then(function (id) { id = Array.isArray(id) ? id[0] : id; return runAction(FINISH, id).then(function () { return rpc('x_delivery_run', 'read', [[id]], { fields: ['x_name', 'x_route_code', 'x_plan', 'x_stop_order', 'x_state', 'x_driver_phone', 'x_note', 'x_entry_id', 'x_collect_text'] }); }); })
      .then(function (r) {
        S.run = Object.assign(S.run || {}, r[0]); S.saved = r[0]; S.busy = false;
        S.msg = r[0].x_plan ? 'Saved as a plan: ' + r[0].x_name + '. The shop sees it on the Runs board. Nothing goes to the driver until the locations are confirmed and you press "Save run".' : 'Saved: ' + r[0].x_name + '. The km are recorded when the run is marked completed.';
        if (history.replaceState) { history.replaceState(null, '', '?run=' + r[0].id); }
        render();
      }).catch(function (e) { S.busy = false; S.err = 'Not saved: ' + e.message; render(); });
  }
  /* a plan that is not needed any more is cancelled, never deleted */
  function dropPlan() {
    S.msg = ''; S.err = ''; S.busy = true; render();
    rpc('x_delivery_run', 'write', [[S.run.id], { x_state: 'cancel' }]).then(function () { location.href = '/delivery-planner'; }).catch(function (e) { S.busy = false; S.err = e.message; render(); });
  }
  function send() {
    S.msg = ''; S.err = ''; S.busy = true; render();
    runAction(SEND, S.run.id).then(function () { S.busy = false; S.run.x_state = 'sent'; S.msg = 'Sent to the driver on WhatsApp.'; render(); })
      .catch(function (e) { S.busy = false; S.err = e.message; render(); });
  }

  function render() {
    /* 16 Dec 2026 (owner): returns and pick-ups that drivers reported and that are still "To enter" are shown at the top of the
       planner, so they are not forgotten (Deliveries > Returns and pick-ups). Counted once when the page opens. */
    if (S.retn === undefined) { S.retn = 0; rpc('x_delivery_return', 'search_count', [[['x_state', '=', 'new']]], {}).then(function (n) { S.retn = n || 0; if (S.retn) { render(); } }).catch(function () { }); }
    var side = document.getElementById('side'); if (!side) { return; }
    var keep = { who: (document.getElementById('who') || {}).value, veh: (document.getElementById('veh') || {}).value, day: (document.getElementById('day') || {}).value };
    var who = keep.who || (S.run && S.run.x_who) || '7', veh = keep.veh || (S.run && S.run.x_vehicle) || 'melissa' /* 2 Dec 2026 (owner): a new run starts with Serge driving Melissa's car */, day = keep.day || (S.run && S.run.x_date) || today();
    var opt = function (v, t, cur) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + t + '</option>'; };
    var h = (S.retn ? '<div style="background:#fff4d6;border:1px solid #e0a800;border-radius:6px;padding:8px 10px;margin:0 0 10px;font-weight:600">' + S.retn + (S.retn === 1 ? ' return or pick-up' : ' returns or pick-ups') + ' to enter. <a href="/odoo/action-1568" target="_top">Open the list</a></div>' : '') + '<h1>Delivery planner</h1><p class="sub">Open deliveries, shop to stops and back. Pickup orders are left out. Courier drop off orders become one drop-off stop per courier; orders marked Courier pick-up, or already handed to the courier, are left out.</p>';
    /* 3 Dec 2026 (owner): every open run carries its number (the one in the link), its number of stops (no time: the number is the identifier), and the
       list of the other open runs stays on screen while one is being edited - two runs of the same day and driver share a name */
    var runLabel = function (r) {
      var n = 0; try { JSON.parse(r.x_stop_order || '[]').forEach(function (p) { n += 1 + (p.group || []).length; }); } catch (e) { }
      return '<b>Run ' + r.id + '</b> · ' + esc(String(r.x_name || '').replace(/^(Run \d+ - )?Delivery run /, '')) + ' · ' + n + (n === 1 ? ' stop' : ' stops') + (r.x_state === 'sent' ? ' · sent' : r.x_plan ? ' · PLAN' : ' · draft'); };
    var others = (S.runs || []).filter(function (r) { return !S.run || r.id !== S.run.id; });
    var list = others.length ? '<div style="margin-top:6px">' + (S.run ? 'Other open runs:' : 'Open runs:') + others.map(function (r) { return '<div><a href="/delivery-planner?run=' + r.id + '">' + runLabel(r) + '</a></div>'; }).join('') + '</div>' : '';
    if (S.run) { h += '<div class="box">Editing ' + runLabel(S.run) + '. <a href="/delivery-planner">Start a new run</a>' + list + '</div>'; }
    else if (others.length) { h += '<div class="box">New run.' + list + '</div>'; }
    h += '<div class="row" style="margin-top:12px"><label>Date<input type="date" id="day" value="' + esc(day) + '"></label><label>Driver<select id="who">' + opt('7', 'Serge', who) + opt('5', 'Melissa', who) + opt('owner', 'Mustafa', who) + '</select></label>' +
      '<label>Vehicle<select id="veh">' + opt('serge', "Serge's", veh) + opt('melissa', "Melissa's", veh) + opt('kangoo', 'SMBF Kangoo', veh) + '</select></label></div>';
    h += '<div class="row"><label>Run starts<select id="startmode">' + opt('shop', 'At the shop', S.start.mode) + opt('first', 'At a delivery, then the shop', S.start.mode) + opt('other', 'At another location', S.start.mode) + '</select></label>';
    if (S.start.mode === 'first') {
      var cand = chosen();
      h += '<label>First delivery<select id="startfirst"><option value="">Choose…</option>' + cand.map(function (s) { return '<option value="' + s.id + '"' + (s.id === S.start.first ? ' selected' : '') + '>' + esc(names(s)) + '</option>'; }).join('') + '</select></label>';
    } else if (S.start.mode === 'other') {
      h += '<label>Start point<br><button class="small" data-a="startpin">' + (S.start.lat == null ? 'Set start point' : 'Move start point') + '</button> ' + (S.start.lat == null ? '<span class="tag bad">Not set</span>' : '<span class="tag ok">Set</span>') + '</label>';
    }
    h += '</div>';
    if (S.start.pick) { h += '<div class="msg">Click on the map where the run starts. <button class="small" data-a="nostartpin">Cancel</button></div>'; }
    h += '<div class="row"><label>Run ends<select id="endmode">' + opt('shop', 'Back at the shop', S.end.mode) + opt('last', 'At the last delivery', S.end.mode) + opt('other', 'At another location', S.end.mode) + '</select></label>';
    if (S.end.mode === 'last') {
      var own = chosen(); if (S.start.mode === 'first' && own.length > 1) { own = own.filter(function (s) { return s.id !== S.start.first; }); }
      if (own.length && !own.some(function (s) { return s.id === S.end.last; })) { var withPin = own.filter(function (s) { return s.lat != null; }); S.end.last = (withPin.length ? withPin.slice().sort(function (a, b) { return far(b) - far(a); })[0] : own[0]).id; }
      h += '<label>Last delivery<select id="endlast">' + own.map(function (s) { return '<option value="' + s.id + '"' + (s.id === S.end.last ? ' selected' : '') + '>' + esc(names(s)) + '</option>'; }).join('') + '</select></label>';
    } else if (S.end.mode === 'other') {
      h += '<label>End point<br><button class="small" data-a="endpin">' + (S.end.lat == null ? 'Set end point' : 'Move end point') + '</button> ' + (S.end.lat == null ? '<span class="tag bad">Not set</span>' : '<span class="tag ok">Set</span>') + '</label>';
    }
    h += '</div>';
    if (S.end.pick) { h += '<div class="msg">Click on the map where the run ends. <button class="small" data-a="noendpin">Cancel</button></div>'; }
    if (S.err) { h += '<div class="err">' + esc(S.err) + '</div>'; }
    if (S.msg) { h += '<div class="msg">' + esc(S.msg) + '</div>'; }
    if (S.pinMove && byId(S.pinMove.id)) { h += '<div class="err" style="position:sticky;top:0;z-index:5;font-weight:600">Move the pin for <b>' + esc(names(byId(S.pinMove.id))) + '</b> to where you dropped it? <button class="small" data-a="pinyes">Move pin</button> <button class="small" data-a="pinno">Put it back</button></div>'; }
    if (S.pinFor) { h += '<div class="msg">Click the place on the map for <b>' + esc(byId(S.pinFor).name) + '</b>. <button class="small" data-a="nopin">Cancel</button></div>'; }
    S.stops.forEach(function (s) { if (s.on && hid(s)) { s.on = false; } });
    var nHid = S.stops.filter(hid).length;
    h += '<h2>Stops (' + ticked().length + ' of ' + (S.stops.length - nHid) + ' ticked)</h2>';
    h += '<label class="leg" style="display:block;margin:0 0 9px;cursor:pointer"><input type="checkbox" data-a="readyonly"' + (S.readyOnly ? ' checked' : '') + '> Show ready orders only' + (nHid ? ' · ' + nHid + ' not ready ' + (nHid === 1 ? 'order' : 'orders') + ' hidden' : '') + '</label>';
    h += '<div class="box" style="margin-bottom:9px"><b>Add a pick-up stop</b> <span class="leg">(no delivery: returns to collect, something to fetch)</span><div style="display:flex;gap:6px;margin-top:6px"><input id="pickq" type="text" placeholder="Customer name" value="' + esc(S.pickq || '') + '" style="flex:1;padding:6px;border:1px solid #b9c9c5;border-radius:6px;font:inherit"><button class="small" data-a="picksearch" style="margin:0">Search</button></div>' +
      (S.pickRes && S.pickRes.length ? '<div style="margin-top:6px">' + S.pickRes.map(function (r) { return '<button class="small" data-a="pickadd" data-id="' + r.id + '">' + esc(r.display_name.replace(/\n[\s\S]*/, '')) + (r.city ? ' · ' + esc(r.city) : '') + '</button>'; }).join('') + '</div>' : '') + '</div>';
    if (!S.stops.length) { h += '<div class="box">No open deliveries.</div>'; }
    else if (nHid === S.stops.length) { h += '<div class="box">No order is marked Ready yet.</div>'; }
    /* Orders that are one stop are drawn together in one box, so the list shows stops, not orders (owner, 24 Nov 2026). */
    var drawn = {}, boxes = [];
    S.stops.forEach(function (s) { if (drawn[s.id]) { return; } var m = s.on && !s.fly ? members(s.g) : s.on && s.fly ? S.stops.filter(function (o) { return o.on && o.fly === s.fly; }) : [s];  /* 18 Dec 2026 (owner): one courier's ticked orders are drawn as one drop-off stop */ if (m.indexOf(s) < 0) { m = [s]; } m.forEach(function (x) { drawn[x.id] = 1; }); if (!hid(s)) { boxes.push(m); } });
    /* 4 Dec 2026 (owner): a heading wherever the scheduled date changes, so the list reads day by day */
    var lastDay = null, runDay = pickDay();
    var dayKey = function (x) { return x.pick ? (S.run ? 'In this run' : 'Pick-up stops') : x.inRun ? 'In this run' : !x.sched ? 'No date' : nice(x.sched) + (x.sched < runDay ? ' · late' : x.sched === runDay ? ' · the run\'s day' : ''); };
    boxes.forEach(function (m) {
      var k = dayKey(m[0]);
      if (k !== lastDay) { lastDay = k; var nk = boxes.filter(function (o) { return dayKey(o[0]) === k; }).length;
        h += '<div class="dayhead">' + esc(k) + ' <span class="leg">(' + nk + (nk === 1 ? ' stop' : ' stops') + ')</span></div>'; }
      if (m.length > 1) {
        var tot = 0; m.forEach(function (x) { if (x.collect === 'collect') { tot += x.custom > 0.005 ? x.custom : (x.invoiced && x.due < 0.005 ? 0 : x.due); } });
        h += (m[0].fly ? '<div class="grp" style="border-color:#c0392b;background:#fdf0ee"><div class="grphead" style="color:#8e2a20">One stop · ' + esc(((courier(m[0].fly) || {}).cname || 'Courier') + ' drop-off') : '<div class="grp"><div class="grphead">One stop · ' + esc(names(m[0]))) + ' · ' + m.length + ' orders' + (tot > 0.005 ? ' · <span class="tag bad">Collect $' + money(tot) + ' in total</span>' : '') + '</div>';
      }
      m.forEach(function (s) {
      if (s.pick) {
        h += '<div class="stop' + (s.on ? '' : ' off') + '" style="border-color:#6b3fa0"><div class="top"><input type="checkbox" data-a="tick" data-id="' + s.id + '"' + (s.on ? ' checked' : '') + '><div class="grow"><b>' + esc(s.name) + '</b> · Pick-up' +
          '<div class="addr">' + esc(s.addr || 'No address') + (s.phone ? ' · ' + esc(s.phone) : '') + '</div>' +
          '<span class="tag" style="background:#ece3f6;color:#4a2a78">Pick-up, no delivery</span><span class="tag ' + (s.pin === 'saved' ? 'ok">Pin saved' : s.pin === 'approx' ? 'warn">Pin is a guess' : 'bad">No location') + '</span><br>' +
          '<input class="picknote" data-id="' + s.id + '" type="text" maxlength="120" value="' + esc(s.note || '') + '" placeholder="What to pick up" style="width:100%;box-sizing:border-box;padding:5px;border:1px solid #b9c9c5;border-radius:6px;font:inherit;margin:4px 0">' +
          '<label style="display:flex;align-items:center;gap:6px;margin:0 0 6px;font-weight:600;color:#4a2a78">Driver pays here $<input class="pickpay" data-id="' + s.id + '" type="number" min="0" step="0.01" value="' + (s.pay > 0.005 ? s.pay.toFixed(2) : '') + '" placeholder="0.00" style="width:110px;padding:5px;border:1px solid #b9c9c5;border-radius:6px;font:inherit"><span class="leg" style="font-weight:400">(taken from the cash he collects; leave empty if nothing to pay)</span></label>' +
          /* 14 Dec 2026 (owner): a pick-up can also carry an amount the driver COLLECTS there (a payment to fetch), counted like cash on a delivery (s.get) */
          '<label style="display:flex;align-items:center;gap:6px;margin:0 0 6px;font-weight:600;color:#1f6b4f">Driver collects here $<input class="pickget" data-id="' + s.id + '" type="number" min="0" step="0.01" value="' + (s.get > 0.005 ? s.get.toFixed(2) : '') + '" placeholder="0.00" style="width:110px;padding:5px;border:1px solid #b9c9c5;border-radius:6px;font:inherit"><span class="leg" style="font-weight:400">(a payment he receives here; added to the cash he hands over)</span></label>' +
          (s.pin === 'approx' ? '<button class="small" data-a="okpin" data-id="' + s.id + '">Pin is right</button>' : '') +
          '<button class="small" data-a="pin" data-id="' + s.id + '">' + (s.pin === 'saved' ? 'Move pin' : 'Set pin') + '</button><button class="small" data-a="pickdel" data-id="' + s.id + '">Remove</button>' +
          (/^https?:\/\//.test(s.link) ? '<a class="leg" target="_blank" rel="noopener" href="' + esc(s.link) + '">Open customer\'s map link</a>' : '') + '</div></div></div>';
        return;
      }
      h += '<div class="stop' + (s.on ? '' : ' off') + '"><div class="top"><input type="checkbox" data-a="tick" data-id="' + s.id + '"' + (s.on ? ' checked' : '') + '><div class="grow"><b>' + esc(s.name) + '</b> · ' + esc(s.order) + ' · $' + money(s.total) +
        '<div class="addr">' + esc(s.addr || 'No address') + (s.phone ? ' · ' + esc(s.phone) : '') + '</div>' +
        /* 18 Dec 2026 (owner): the order's internal note and note for the driver (never printed) */
        (s.inote ? '<div class="nt in"><b>Internal note:</b> ' + esc(s.inote) + '</div>' : '') + (s.dnote ? '<div class="nt dr"><b>Note for the driver:</b> ' + esc(s.dnote) + '</div>' : '') +
        '<span class="tag ' + (s.packed ? 'ok">Ready ' + esc(readyAt(s.packed)) : 'warn">Not ready') + '</span>' + (s.ready ? '' : '<span class="tag warn">Waiting for stock</span>') + (s.sched ? '<span class="tag' + (s.sched < pickDay() ? ' bad">Late · was due ' : s.sched === pickDay() ? ' ok">Due ' : ' bad">Due ' /* 2 Dec 2026 (owner): a date that is not the run's day is red, only the run's own day is green */) + esc(nice(s.sched)) + '</span>' : '') + (s.more && s.more.length ? '<span class="tag">' + (s.more.length + 1) + ' warehouses, one delivery</span>' : '') + '<span class="tag ' + (s.invoiced ? 'ok">Invoiced' : 'warn">Not invoiced') + '</span><span class="tag">' + esc(s.company) + '</span>' + payTag(s) +
        (s.other ? '<span class="tag warn">In ' + esc(s.other) + '</span>' : '') +
        (function () { var m = s.on && !s.fly ? members(s.g) : []; return m.length > 1 ? '<span class="tag ok">One stop with ' + esc(m.filter(function (o) { return o !== s; }).map(function (o) { return (o.name === s.name ? '' : o.name + ' ') + o.order; }).join(', ')) + '</span>' : ''; })() +
        (s.fly ? '<span class="tag bad">' + esc((courier(s.fly) || {}).cname || 'Courier') + '</span><br>' : '<span class="tag ' + (s.pin === 'saved' ? 'ok">Pin saved' : s.pin === 'approx' ? 'warn">Pin is a guess' : 'bad">No location') + '</span><br>') +
        (!s.fly && s.pin === 'approx' ? '<button class="small" data-a="okpin" data-id="' + s.id + '">Pin is right</button>' : '') +
        (s.fly ? '' : '<button class="small" data-a="pin" data-id="' + s.id + '">' + (s.pin === 'saved' ? 'Move pin' : 'Set pin') + '</button>') +
        (function () { var dc = dropCouriers();
          if (s.fly) { return '<button class="small" data-a="nofly" data-id="' + s.id + '">Back to our driver</button><button class="small" data-a="handed" data-id="' + s.id + '">Handed to courier</button>'; }
          if (!dc.length) { return ''; }
          if (dc.length === 1) { return '<button class="small" data-a="fly" data-c="' + dc[0].cid + '" data-id="' + s.id + '">Send with courier</button>'; }
          return '<select class="flysel" data-id="' + s.id + '" style="font-size:12px;padding:3px 4px;margin:4px 4px 0 0;border:1px solid #b9c9c5;border-radius:6px"><option value="">Send with courier…</option>' + dc.map(function (c) { return '<option value="' + c.cid + '">' + esc(c.cname) + '</option>'; }).join('') + '</select>'; })() +
        '<button class="small" data-a="' + (s.collect === 'collect' ? 'account' : 'collect') + '" data-id="' + s.id + '">' + (s.collect === 'collect' ? 'Put on account' : 'Collect on delivery') + '</button>' +
        (s.fly ? '' : '<button class="small" data-a="' + (s.collect === 'whish' ? 'account' : 'whish') + '" data-id="' + s.id + '">' + (s.collect === 'whish' ? 'Put on account' : 'Pays by Whish') + '</button>') +
        (s.collect !== 'collect' || s.fly ? '' : S.amt === s.id ? '<input class="amtin" type="number" min="0" step="0.01" value="' + (s.custom > 0.005 ? s.custom.toFixed(2) : '') + '" placeholder="Amount $" style="width:90px;padding:2px 4px;font-size:12px;margin:4px 4px 0 0"><button class="small" data-a="amtok" data-id="' + s.id + '">OK</button>' : '<button class="small" data-a="amt" data-id="' + s.id + '">Other amount</button>') +
        (function () { if (s.fly || !s.on) { return ''; } var m = members(s.g), out = '';
          if (m.some(function (o) { return o.partner !== s.partner; })) { out += '<button class="small" data-a="split" data-id="' + s.id + '">Split into its own stop</button>'; }
          var others = [], seen = {}; S.stops.forEach(function (o) { if (o.on && !o.fly && !o.pick && o.g !== s.g && !seen[o.g]) { seen[o.g] = 1; others.push(head(o)); } });
          others.filter(function (o) { return members(o.g).some(function (x) { return linked(s, x); }); }).forEach(function (o) { out += '<button class="small" data-a="join" data-id="' + s.id + '" data-to="' + o.id + '">Combine with ' + esc(names(o)) + '</button>'; });
          if (others.length) { out += '<select class="joinsel" data-id="' + s.id + '" style="width:auto;padding:2px 4px;font-size:12px;margin:4px 4px 0 0"><option value="">Same stop as…</option>' + others.map(function (o) { return '<option value="' + o.id + '">' + esc(names(o)) + '</option>'; }).join('') + '</select>'; }
          return out; })() +
        (/^https?:\/\//.test(s.link) ? '<a class="leg" target="_blank" rel="noopener" href="' + esc(s.link) + '">Open customer\'s map link</a>' : '') +
        '</div></div></div>';
      });
      if (m.length > 1) { h += '</div>'; }
    });
    h += '<button class="main" data-a="plan"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Working…' : 'Plan best route') + '</button>';
    if (S.route) {
      var r = S.route, dk = r.base ? r.base.km - r.km : 0, dm = r.base ? r.base.minutes - r.minutes : 0;
      h += '<h2>Route</h2><div class="box"><div class="big">' + (r.order.length + (r.nopin || []).length) + ' stops · ' + r.km.toFixed(1) + ' km · ' + dur(r.minutes) + ' driving' + (unsure().length ? ' (estimate)' : '') + '</div>' +
        (r.manual ? (!S.best ? '<div class="leg">The saved order.</div>' : '<div class="leg">Your own order. Google\'s best order was ' + (r.km - S.best.km > 0.05 ? (r.km - S.best.km).toFixed(1) + ' km shorter' : 'the same length') + '.</div>') :
          (dk > 0.05 || dm > 0 ? '<div class="leg">Best order saves ' + Math.max(dk, 0).toFixed(1) + ' km and ' + Math.max(dm, 0) + ' min compared with the list order.</div>' : '<div class="leg">The list order was already the best one.</div>')) + '<div style="margin-top:8px">';
      r.order.forEach(function (id, i) {
        var s = byId(id), l = r.legs[i];
        h += '<div style="margin:6px 0"><span class="num">' + (i + 1) + '</span><b>' + esc(names(s)) + '</b> <span class="leg">' + esc(s.virtual ? flyOrders(s.cid).map(function (f) { return f.order; }).join(', ') : members(s.g).map(function (m) { return m.order; }).join(', ')) + (l ? ' · ' + l.km.toFixed(1) + ' km, ' + l.minutes + ' min from ' + (r.hop && i === 1 ? 'the shop' : S.start.mode === 'other' && i === 0 ? 'the start point' : 'previous') : r.hop && i === 0 ? ' · the run starts here' : '') + '</span> ' + (s.pin === 'saved' ? '' : '<span class="tag warn">Location is a guess</span> ') +
          '<button class="small" data-a="up" data-id="' + id + '"' + (i === 0 || (r.hop && i === 1) || S.busy ? ' disabled' : '') + '>▲</button><button class="small" data-a="down" data-id="' + id + '"' + (i === r.order.length - 1 || (r.hop && i === 0) || S.busy ? ' disabled' : '') + '>▼</button></div>';
        if (r.hop && i === 0) { h += '<div class="leg" style="margin:6px 0 6px 4px">Then to the shop to load the other orders: ' + r.hop.km.toFixed(1) + ' km, ' + r.hop.minutes + ' min</div>'; }
      });
      (r.nopin || []).forEach(function (id, i) { var s = byId(id);
        h += '<div style="margin:6px 0"><span class="num" style="background:#b5651d">' + (r.order.length + i + 1) + '</span><b>' + esc(names(s)) + '</b> <span class="leg">' + esc(members(s.g).map(function (m) { return m.order; }).join(', ')) + '</span> <span class="tag bad">No location yet · placed last, km not counted</span></div>'; });
      var back = r.legs[r.order.length];
      h += (S.end.mode === 'last' ? '<div class="leg">The run ends at the last delivery. No return leg is counted.</div>' : '<div class="leg">' + (S.end.mode === 'other' ? 'To the end point' : 'Back to the shop') + (back ? ': ' + back.km.toFixed(1) + ' km, ' + back.minutes + ' min' : '') + '</div>') + '</div>' +
        '<div style="margin-top:10px"><button class="main" data-a="save"' + (S.busy ? ' disabled' : '') + '>' + (S.run && !S.run.x_plan ? 'Save changes' : 'Save run') + '</button> ' + (!S.run || S.run.x_plan ? '<button data-a="saveplan"' + (S.busy ? ' disabled' : '') + '>' + (S.run ? 'Save plan changes' : 'Save as plan') + '</button> ' : '') + '<a target="_blank" rel="noopener" href="' + esc(routeUrl()) + '">Preview in Google Maps</a></div></div>';
    }
    if (S.route && !(S.saved && S.saved.x_route_code)) {
      if (!S.run || S.run.x_plan) { h += '<div class="leg" style="margin-top:8px">A plan shows the shop which orders go out together, even when a location is not confirmed yet. It cannot be sent to the driver. "Save run" turns it into a real run.</div>'; }
      if (S.err) { h += '<div class="err">' + esc(S.err) + '</div>'; } if (S.msg) { h += '<div class="msg">' + esc(S.msg) + '</div>'; }
    }
    if (S.run && S.run.x_plan) { h += '<div style="margin-top:8px">' + (S.dropAsk ? 'Cancel this plan? The orders stay open. <button class="small" data-a="dropyes">Yes, cancel the plan</button><button class="small" data-a="dropno">Keep it</button>' : '<button class="small" data-a="dropplan">Cancel this plan</button>') + '</div>'; }
    if (S.saved && S.saved.x_route_code) {
      var short = 'https://www.smbfoods-lb.com/r/' + S.saved.x_route_code;
      h += '<div class="box"><b>Link for the driver</b><div class="link"><a target="_blank" rel="noopener" href="' + short + '">' + short + '</a></div>' +
        (S.saved.x_collect_text ? '<div style="margin-top:8px"><b>For the driver</b>' + String(S.saved.x_collect_text).split(' | ').map(function (t) { return '<div class="leg">' + esc(t) + '</div>'; }).join('') + '</div>' : '') +
        (S.saved.x_note ? '<div class="err">' + esc(S.saved.x_note) + '</div>' : '') +
        '<div style="margin-top:8px">' + ('<button class="main" data-a="send"' + (S.busy ? ' disabled' : '') + '>' + (S.run.x_state === 'sent' ? 'Send updated route on WhatsApp' : who === 'owner' ? 'Send to me on WhatsApp' : 'Send to driver on WhatsApp') + '</button> ') + '<button data-a="copy">Copy link</button> <button data-a="copylist">Copy stop list</button></div>' +
        /* repeated here: the same notice at the top of the panel is out of view when these buttons are pressed */
        (S.err ? '<div class="err">' + esc(S.err) + '</div>' : '') + (S.msg ? '<div class="msg">' + esc(S.msg) + '</div>' : '') + '</div>';
    }
    side.innerHTML = h;
  }

  function onClick(e) {
    var t = e.target.closest('[data-a]'); if (!t) { return; }
    var a = t.getAttribute('data-a'), id = parseInt(t.getAttribute('data-id'), 10), s = byId(id);
    if (a === 'readyonly') { S.readyOnly = t.checked; try { localStorage.setItem('smbReadyOnly', S.readyOnly ? '1' : '0'); } catch (e2) { } if (S.stops.some(function (o) { return o.on && hid(o); })) { S.route = null; S.saved = null; drawLine(null); } return render(); }
    if (a === 'tick') { s.on = t.checked; S.route = null; S.saved = null; drawLine(null); render(); }
    else if (a === 'pinyes') { var pm = S.pinMove, ps2 = pm ? byId(pm.id) : null; S.pinMove = null; if (ps2) { setPin(ps2, pm.lat, pm.lng); } else { render(); } }
    else if (a === 'pinno') { undoPin(); S.msg = 'Pin put back. Nothing was changed.'; render(); }
    else if (a === 'pin') { S.pinFor = id; S.msg = ''; S.err = ''; render(); }
    else if (a === 'nopin') { S.pinFor = null; render(); }
    else if (a === 'endpin') { S.end.pick = true; S.start.pick = false; S.pinFor = null; S.msg = ''; S.err = ''; render(); }
    else if (a === 'noendpin') { S.end.pick = false; render(); }
    else if (a === 'startpin') { S.start.pick = true; S.end.pick = false; S.pinFor = null; S.msg = ''; S.err = ''; render(); }
    else if (a === 'nostartpin') { S.start.pick = false; render(); }
    else if (a === 'okpin') { setPin(s, s.lat, s.lng); }
    else if (a === 'picksearch') { pickSearch(); }
    else if (a === 'pickadd') { pickAdd(id); }
    else if (a === 'pickdel') { if (s.marker) { s.marker.setMap(null); } S.stops = S.stops.filter(function (o) { return o.id !== s.id; }); S.route = null; S.saved = null; drawLine(null); S.msg = 'Pick-up stop removed.'; render(); }
    else if (a === 'fly') { setFly(s, parseInt(t.getAttribute('data-c'), 10) || 0); }
    else if (a === 'nofly') { setFly(s, 0); }
    else if (a === 'handed') { handed(s); }
    else if (a === 'split') { split(s); }
    else if (a === 'join') { combine(s, byId(parseInt(t.getAttribute('data-to'), 10))); }
    else if (a === 'collect' || a === 'account' || a === 'whish') { setCollect(s, a); }
    else if (a === 'amt') { S.amt = s.id; render(); }
    else if (a === 'amtok') { var box = document.querySelector('.amtin'); setAmount(s, box ? box.value : 0); }
    else if (a === 'copylist') {
      var text = S.saved.x_name + '\n' + String(S.saved.x_collect_text || '').split(' | ').join('\n') + '\nRoute: https://www.smbfoods-lb.com/r/' + S.saved.x_route_code;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { S.msg = 'Stop list copied.'; render(); }).catch(function () { S.msg = 'Select the list above and copy it.'; render(); });
    }
    else if (a === 'plan') { plan(false); }
    else if (a === 'up') { move(id, -1); }
    else if (a === 'down') { move(id, 1); }
    else if (a === 'save') { save(false); }
    else if (a === 'saveplan') { save(true); }
    else if (a === 'dropplan') { S.dropAsk = true; render(); }
    else if (a === 'dropno') { S.dropAsk = false; render(); }
    else if (a === 'dropyes') { dropPlan(); }
    else if (a === 'send') { send(); }
    else if (a === 'copy') {
      var link = 'https://www.smbfoods-lb.com/r/' + S.saved.x_route_code;
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { S.msg = 'Link copied.'; render(); }).catch(function () { S.msg = 'Select the link above and copy it.'; render(); });
    }
  }

  load().then(loadPickups).then(function () {
    el.innerHTML = '<div id="side"></div><div id="map"></div>';
    document.getElementById('side').addEventListener('click', onClick);
    document.getElementById('side').addEventListener('change', function (e) { if (e.target.id === 'day') { if (!S.run) { autoTick(e.target.value); S.route = null; S.saved = null; drawLine(null); if (S.map && window.google) { S.stops.forEach(marker); S.couriers.forEach(function (c) { c.on = flyOrders(c.cid).length > 0; marker(c); }); } } render(); return; }
      if (e.target.className === 'flysel') { var fs = byId(parseInt(e.target.getAttribute('data-id'), 10)), fc = parseInt(e.target.value, 10) || 0; if (fs && fc) { setFly(fs, fc); } return; }
      if (e.target.className === 'picknote') { var ps = byId(parseInt(e.target.getAttribute('data-id'), 10)); if (ps) { ps.note = e.target.value; S.saved = null; } return; }
      if (e.target.className === 'pickget') { var pg = byId(parseInt(e.target.getAttribute('data-id'), 10)); if (pg) { var gv = parseFloat(e.target.value); pg.get = gv > 0 ? Math.round(gv * 100) / 100 : 0; S.saved = null; } return; }
      if (e.target.className === 'pickpay') { var pp = byId(parseInt(e.target.getAttribute('data-id'), 10)); if (pp) { var v = parseFloat(e.target.value); pp.pay = v > 0 ? Math.round(v * 100) / 100 : 0; S.saved = null; } return; }
      if (e.target.id === 'startmode') { S.start.mode = e.target.value; S.start.pick = false; S.route = null; S.saved = null; drawLine(null); startMarker(); render(); }
      if (e.target.id === 'startfirst') { S.start.first = parseInt(e.target.value, 10) || null; S.route = null; S.saved = null; drawLine(null); render(); }
      if (e.target.id === 'endmode') { S.end.mode = e.target.value; S.end.pick = false; S.route = null; S.saved = null; drawLine(null); endMarker(); render(); }
      if (e.target.className === 'joinsel' && e.target.value) { combine(byId(parseInt(e.target.getAttribute('data-id'), 10)), byId(parseInt(e.target.value, 10))); return; }
      if (e.target.id === 'endlast') { S.end.last = parseInt(e.target.value, 10); S.route = null; S.saved = null; drawLine(null); render(); }
      if (e.target.id === 'who') { document.getElementById('veh').value = e.target.value === '5' ? 'melissa' : e.target.value === 'owner' ? 'kangoo' : 'serge'; } });
    render();
    return loadMaps().then(function () {
      S.map = new google.maps.Map(document.getElementById('map'), { center: SHOP, zoom: 12, mapTypeControl: false, streetViewControl: false });
      new google.maps.Marker({ map: S.map, position: SHOP, title: 'Shop', label: { text: 'S', color: '#fff', fontWeight: '700' }, icon: { path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW, scale: 7, fillColor: '#3fa06f', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2, labelOrigin: new google.maps.Point(0, -3) } });
      S.map.addListener('click', function (e) { if (S.start.pick) { S.start.lat = e.latLng.lat(); S.start.lng = e.latLng.lng(); S.start.pick = false; S.route = null; S.saved = null; drawLine(null); startMarker(); render(); return; } if (S.end.pick) { S.end.lat = e.latLng.lat(); S.end.lng = e.latLng.lng(); S.end.pick = false; S.route = null; S.saved = null; drawLine(null); endMarker(); render(); return; } if (S.pinFor) { setPin(byId(S.pinFor), e.latLng.lat(), e.latLng.lng()); } });
      return geocodeMissing().then(function () { drawLine(null); endMarker(); startMarker(); fit(); render();
        /* 21 Dec 2026 (owner): a saved run opened again shows its saved route, in the saved order. It used to show only
           "Plan best route", and pressing it put Google's order back over the order the owner had set by hand. Done only
           while the run still holds exactly the saved stops. */
        if (S.run) { var so = []; try { so = JSON.parse(S.run.x_stop_order || '[]').map(function (p) { return p.picking; }); } catch (e3) { }
          var ch = chosen().map(function (s) { return s.id; }), ord = so.filter(function (id) { return ch.indexOf(id) >= 0; });
          if (ord.length && ord.length === ch.length && ord.length === so.length) { S.restore = ord; plan(true); } } });
    });
  }).catch(function (e) {
    if (!document.getElementById('side')) { el.innerHTML = '<div id="side"></div>'; var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
    S.err = e.message; render();
  });
})();
