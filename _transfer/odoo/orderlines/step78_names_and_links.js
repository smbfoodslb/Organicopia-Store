/* 28 Dec 2026 (owner). step78({host, dry, part:'names'|'links'|undefined}). Safe to run again.
   names: Odoo 20 groups the order-line fields into <column> elements, so the widths of view 5266 (set on the fields) stopped
          working; the same widths are now also set on the columns, and a long product name continues on a second line.
   links: WhatsApp templates whose free text kept Meta's sample (somebody else's link, "$7.95") when sent by hand from an
          order now read the value from the order: x_loc_url (own location link) and x_pickup_money (money sentence). The
          automatic senders still pass free_text_1; with no free text left in the template it is simply not used. */
window.step78 = async function (o) {
  if (location.host !== o.host) { throw new Error('This tab is on ' + location.host); }
  const rpc = async (m, f, a, k) => { const j = await (await fetch('/web/dataset/call_kw/' + m + '/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { model: m, method: f, args: a || [], kwargs: k || {} } }) })).json(); if (j.error) { throw new Error(m + '.' + f + ': ' + (j.error.data && j.error.data.message || j.error.message)); } return j.result; };
  const id = r => Array.isArray(r) ? r[0] : r, log = [];
  if (o.part !== 'links') {
    const v = (await rpc('ir.ui.view', 'search_read', [[['key', '=', 'smb.sale_order_line_widths']]], { fields: ['arch_db'] })), MARK = 'Odoo 20 columns';
    if (v.length !== 1) { throw new Error('width view: ' + v.length + ' found'); }
    const L = "//field[@name='order_line']/list/column", P = (x, w) => '  <xpath expr="' + x + '" position="attributes"><attribute name="width">' + w + 'px</attribute></xpath>\n';
    const add = '  <!-- ' + MARK + ' (28 Dec 2026): the fields now sit in grouped columns, and only the column\'s own width counts -->\n' +
      P(L + "[@name='sol_qty']", 60) + P(L + "[field[@name='qty_delivered']]", 65) + P(L + "[@name='price_unit']", 72) +
      P('(' + L + "[field[@name='price_subtotal'] and field[@name='price_total']])[1]", 85) + P('(' + L + "[field[@name='price_subtotal'] and field[@name='price_total']])[2]", 85);
    if (v[0].arch_db.includes(MARK)) { log.push('widths already in'); }
    else if (o.dry) { log.push('widths: would extend view ' + v[0].id); }
    else { const i = v[0].arch_db.lastIndexOf('</data>'); if (i < 0) { throw new Error('unexpected view text'); } await rpc('ir.ui.view', 'write', [[v[0].id], { arch_db: v[0].arch_db.slice(0, i) + add + v[0].arch_db.slice(i) }]); log.push('widths: view ' + v[0].id); }
    const url = '/smb_order_lines/static/src/order_lines.css', css = '/* Sales order lines: the whole product name, on two lines when it is long (owner, 28 Dec 2026) */\n.o_field_sol_product_many2one .o_many2one a.text-truncate, .o_field_sol_product_many2one .o_many2one span.text-truncate { white-space: normal; overflow: visible; text-overflow: clip; }\n';
    const w = (await rpc('ir.actions.server', 'search_read', [[['name', '=', 'Kit installer: write a website file'], ['code', 'ilike', "'raw': v['content'].encode('utf-8'), 'url': v['url']"]]], { fields: ['name'], order: 'id desc', limit: 1 }))[0];
    if (!w) { throw new Error('file writer missing'); }
    if (o.dry) { log.push('style file: would write ' + url); }
    else {
      const old = (await rpc('ir.attachment', 'search', [[['url', '=', url]]]))[0] || 0;
      await rpc('ir.actions.server', 'run', [[w.id]], { context: { kit_asset: { id: old, name: 'smb_order_lines.css', content: css, url: url, mimetype: 'text/css' } } });
      let as = (await rpc('ir.asset', 'search', [[['path', '=', url]]]))[0];
      if (!as) { as = id(await rpc('ir.asset', 'create', [[{ name: 'SMB: whole product names on order lines', bundle: 'web.assets_backend', path: url }]])); }
      log.push('style: attachment ' + (await rpc('ir.attachment', 'search', [[['url', '=', url]]])) + ' asset ' + as);
    }
  }
  if (o.part !== 'names') {
    const so = (await rpc('ir.model', 'search', [[['model', '=', 'sale.order']]]))[0];
    const INV = "# the same invoices as in \"Whish payment reminder\"\nfor r in self:\n    o = r.sudo()\n    allinv = o.invoice_ids.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice').sorted('id')\n    inv = allinv.filtered(lambda m: m.payment_state in ('not_paid', 'partial') and m.amount_residual > 0.005)\n";
    const F = {
      x_loc_url: ['Own location link', 'access_token', "for r in self:\n    link = ''\n    if r._origin:\n        url = r._origin.sudo().get_portal_url()\n        if 'access_token=' in url:\n            link = 'https://www.organicopia-lb.com/delivery-location?o=%s&t=%s' % (r._origin.id, url.split('access_token=')[1].split('&')[0])\n    r['x_loc_url'] = link\n"],
      x_pickup_money: ['Money sentence for the pick-up message', 'x_collect,x_collect_amount,x_amount_open,amount_total,pricelist_id', "# the same sentence as in \"Order: Mark Ready\"\nfor r in self:\n    o = r.sudo()\n    mode = o.x_collect or ('collect' if o.pricelist_id.id in (27,) else 'account')\n    invoiced = o.order_line.invoice_lines.move_id.filtered(lambda mv: mv.state == 'posted')\n    due = o.x_amount_open if invoiced else o.amount_total\n    if o.x_collect_amount > 0.005 and mode != 'account':\n        due = o.x_collect_amount\n    if mode == 'account':\n        money = 'Nothing to pay at pickup: it is on your account.'\n    elif due < 0.005:\n        money = 'Your order is already paid.'\n    elif mode == 'whish':\n        money = 'Amount to pay by Whish: $%.2f.' % due\n    else:\n        money = 'Amount to pay at pickup: $%.2f.' % due\n    r['x_pickup_money'] = money\n"],
      x_whish_invoices: ['Whish reminder: invoice', 'invoice_ids.payment_state,invoice_ids.state', INV + "    r['x_whish_invoices'] = ', '.join((inv or allinv).mapped('name')) or 'not invoiced yet'\n"],
      x_whish_delivered: ['Whish reminder: delivered on', 'picking_ids.state,picking_ids.date_done', "# the same date as in \"Whish payment reminder\"\nfor r in self:\n    done = r.sudo().picking_ids.filtered(lambda p: p.state == 'done' and p.picking_type_code == 'outgoing' and p.date_done).sorted('date_done')\n    r['x_whish_delivered'] = (done[-1].date_done + datetime.timedelta(hours=3 if 4 <= done[-1].date_done.month <= 10 else 2)).strftime('%d %b %Y').lstrip('0') if done else 'not delivered yet'\n"],
      x_whish_total: ['Whish reminder: total', 'invoice_ids.amount_residual,invoice_ids.state,amount_total,currency_id', INV + "    sym = o.currency_id.symbol or '$'\n    r['x_whish_total'] = '%s%.2f' % (sym, sum(inv.mapped('amount_residual'))) if inv else ('%s0.00 (already paid)' % sym if allinv else '%s%.2f' % (sym, o.amount_total))\n"]
    };
    for (const n in F) {
      const ex = (await rpc('ir.model.fields', 'search', [[['model', '=', 'sale.order'], ['name', '=', n]]]))[0];
      if (ex) { log.push(n + ' already in #' + ex); } else if (o.dry) { log.push(n + ': would create'); }
      else { log.push(n + ' #' + id(await rpc('ir.model.fields', 'create', [[{ name: n, field_description: F[n][0], model_id: so, ttype: 'char', state: 'manual', store: false, readonly: true, copied: false, depends: F[n][1], compute: F[n][2] }]]))); }
    }
    const L3 = { '{{3}}': 'x_loc_url' }, T = { delivery_location_request: L3, delivery_location_reminder: L3, delivery_location_ask: L3, order_ready_pickup: { '{{3}}': 'x_pickup_money' }, whish_payment_reminder: { '{{2}}': 'x_whish_invoices', '{{3}}': 'x_whish_delivered', '{{4}}': 'x_whish_total' } };
    const ts = await rpc('whatsapp.template', 'search_read', [[['model', '=', 'sale.order']]], { fields: ['name', 'template_name', 'status', 'variable_ids'], context: { active_test: false } });
    for (const t of ts) {
      const vs = await rpc('whatsapp.template.variable', 'read', [t.variable_ids, ['name', 'line_type', 'field_type', 'field_name']]), fr = vs.filter(x => x.field_type === 'free_text');
      const want = T[t.template_name]; if (!want) { if (fr.length) { log.push('left alone: ' + t.id + ' ' + t.name); } continue; }
      if (!fr.length) { log.push(t.id + ' already reads the order'); continue; }
      if (fr.some(x => !want[x.name])) { throw new Error('unexpected variables on ' + t.id); }
      for (const x of fr) { if (!o.dry) { await rpc('whatsapp.template.variable', 'write', [[x.id], { field_type: 'field', field_name: want[x.name] }]); } log.push(t.id + ' ' + t.template_name + ' ' + x.name + (o.dry ? ' would read ' : ' > ') + want[x.name]); }
      if (!o.dry) { log.push(t.id + ' status ' + (await rpc('whatsapp.template', 'read', [[t.id], ['status']]))[0].status); }
    }
  }
  return log.join('\n');
};
