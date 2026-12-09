# Reorder watch: works out, per stocked product, how fast it is used, how many days the
# stock will last and the date by which it must be re-ordered, from the product's supply
# route (lead time, notice). Run nightly by a scheduled action; with context smb_rw_mail
# it also emails the weekly summary (smb_rw_preview: keeps the email text in the system
# parameter smb.reorder.preview instead of sending). Only reads stock and writes the
# x_rw_* fields on products: it never creates a purchase order.
# Use a day = sales to customers + manufacturing use over the window, divided by the days the
# product was actually in stock (at least smb.reorder.min_days), so a stock-out does not hide demand.
ICP = env['ir.config_parameter'].sudo()
WIN = int(ICP.get_param('smb.reorder.window_days', '90'))
MINDAYS = int(ICP.get_param('smb.reorder.min_days', '30'))
today = datetime.date.today()
start = today - datetime.timedelta(days=WIN)
allco = env['res.company'].sudo().search([])
feeder = allco.filtered(lambda c: c.partner_id.country_id.code == 'US')
home = allco - feeder
own = allco.mapped('partner_id').ids
Loc = env['stock.location'].sudo().with_context(active_test=False)
INT = set(Loc.search([('usage', '=', 'internal'), ('company_id', 'in', home.ids)]).ids)
FINT = Loc.search([('usage', '=', 'internal'), ('company_id', 'in', feeder.ids)]).ids
CUST = set(Loc.search([('usage', '=', 'customer')]).ids)

def qsum(locs):
    res = {}
    if locs:
        for g in env['stock.quant'].sudo().read_group([('location_id', 'in', list(locs))], ['quantity:sum'], ['product_id'], lazy=False):
            res[g['product_id'][0]] = g['quantity']
    return res

onhand = qsum(INT)
incoming = qsum(FINT)
POL = env['purchase.order.line'].sudo()
for l in POL.search([('order_id.state', 'in', ['purchase', 'done']), ('partner_id', 'not in', own), ('product_id', '!=', False), ('display_type', '=', False)]):
    if l.product_qty and l.qty_received < l.product_qty:
        left = (l.product_qty - l.qty_received) * (l.product_uom_qty / l.product_qty)
        incoming[l.product_id.id] = incoming.get(l.product_id.id, 0.0) + left

use = {}
delta = {}
moves = env['stock.move'].sudo().search([('state', '=', 'done'), ('date', '>=', str(start) + ' 00:00:00'), ('company_id', 'in', home.ids)])
for m in moves:
    s_in = m.location_id.id in INT
    d_in = m.location_dest_id.id in INT
    if s_in == d_in:
        continue
    pid = m.product_id.id
    day = m.date.date()
    q = m.product_qty
    dd = delta.setdefault(pid, {})
    dd[day] = dd.get(day, 0.0) + (q if d_in else -q)
    partner = m.picking_id.partner_id.commercial_partner_id.id
    if s_in and m.raw_material_production_id:
        use[pid] = use.get(pid, 0.0) + q
    elif s_in and m.location_dest_id.id in CUST and partner not in own:
        use[pid] = use.get(pid, 0.0) + q
    elif d_in and m.location_id.id in CUST and partner not in own:
        use[pid] = use.get(pid, 0.0) - q

P = env['product.product'].sudo()
prods = P.search([('is_storable', '=', True)])
now = datetime.datetime.now()
rows = []
for p in prods:
    oh = onhand.get(p.id, 0.0)
    inc = incoming.get(p.id, 0.0)
    u = max(use.get(p.id, 0.0), 0.0)
    # days in the window on which the product was in stock (walking back from today)
    dd = delta.get(p.id, {})
    stock = oh
    active = 0
    for i in range(WIN + 1):
        day = today - datetime.timedelta(days=i)
        ch = dd.get(day, 0.0)
        if stock > 0.0005 or (stock - ch) > 0.0005:
            active += 1
        stock -= ch
    daily = u / max(active, MINDAYS) if u > 0 else 0.0
    route = p.x_rw_route_id
    lead = p.x_rw_lead_own or route.x_lead_days
    alert = p.x_rw_alert_own or route.x_alert_days
    vals = {'x_rw_daily_use': daily, 'x_rw_monthly_use': daily * 30, 'x_rw_on_hand': oh, 'x_rw_incoming': inc,
            'x_rw_checked': now, 'x_rw_cover_days': 0, 'x_rw_order_by': False, 'x_rw_suggest_qty': 0.0}
    if daily <= 0:
        vals['x_rw_state'] = 'quiet'
    else:
        total = max(oh, 0.0) + inc
        cover = int(total / daily)
        vals['x_rw_cover_days'] = int(max(oh, 0.0) / daily)
        if not route:
            vals['x_rw_state'] = 'unset'
        elif not lead and not alert:
            # a route with no lead time and no warning level is not watched (made in-house: its ingredients are)
            vals['x_rw_state'] = 'ok'
        else:
            vals['x_rw_order_by'] = today + datetime.timedelta(days=max(min(cover - lead, 3650), 0))
            vals['x_rw_state'] = 'now' if cover <= lead else ('soon' if cover <= alert else 'ok')
            need = daily * (lead + route.x_cover_days) - total
            if need > 0:
                vals['x_rw_suggest_qty'] = (int(need) + (1 if need > int(need) else 0)) if need >= 5 else round(need, 2)
    p.write(vals)
    if vals['x_rw_state'] in ('now', 'soon'):
        rows.append((route.x_sequence, route.x_name, vals['x_rw_state'], vals['x_rw_order_by'], p.display_name, p.uom_id.name, oh, inc, daily * 30, vals['x_rw_cover_days'], vals['x_rw_suggest_qty']))

if env.context.get('smb_rw_mail') or env.context.get('smb_rw_preview'):
    rows.sort(key=lambda r: (r[0], r[1], r[3], r[9]))
    n_now = len([r for r in rows if r[2] == 'now'])
    n_soon = len(rows) - n_now
    unset = P.search_count([('x_rw_state', '=', 'unset')])
    def num(x):
        return ('%.2f' % x).rstrip('0').rstrip('.')
    td = 'style="padding:4px 8px;border-bottom:1px solid #ddd;text-align:%s"'
    h = '<div style="font-family:Arial,sans-serif;font-size:14px"><p><b>%s to order now, %s coming up.</b> Based on the last %s days of sales and manufacturing use.</p>' % (n_now, n_soon, WIN)
    last = None
    for r in rows:
        if r[1] != last:
            if last is not None:
                h += '</table>'
            last = r[1]
            h += '<h3 style="margin:16px 0 4px">%s</h3><table style="border-collapse:collapse;font-size:13px"><tr>' % r[1]
            for c, a in (('Product', 'left'), ('Order by', 'left'), ('In stock', 'right'), ('On the way', 'right'), ('Used a month', 'right'), ('Stock lasts', 'right'), ('Suggested order', 'right')):
                h += '<th %s>%s</th>' % (td % a, c)
            h += '</tr>'
        when = ('<b style="color:#b00020">Now%s</b>' % (' - out of stock' if r[6] <= 0 else '')) if r[2] == 'now' else r[3].strftime('%d %b %Y')
        h += '<tr><td %s>%s</td><td %s>%s</td><td %s>%s %s</td><td %s>%s</td><td %s>%s</td><td %s>%s days</td><td %s>%s</td></tr>' % (
            td % 'left', r[4], td % 'left', when, td % 'right', num(r[6]), r[5], td % 'right', num(r[7]), td % 'right', num(r[8]), td % 'right', r[9], td % 'right', num(r[10]))
    if last is not None:
        h += '</table>'
    if unset:
        h += '<p>%s products are selling but have no supply route yet, so they are not watched. Open Purchase &gt; Reorder watch and use the "No route yet" filter.</p>' % unset
    h += '<p style="color:#666">"On the way" counts open purchase orders and stock held by the US company. Nothing is ordered automatically.</p></div>'
    subject = 'Reorder watch: %s to order now, %s coming up' % (n_now, n_soon)
    if env.context.get('smb_rw_preview'):
        ICP.set_param('smb.reorder.preview', subject + '\n' + h)
    elif rows:
        to = ICP.get_param('smb.reorder.email_to') or env.user.email
        if to:
            env['mail.mail'].sudo().create({'subject': subject, 'body_html': h, 'email_to': to, 'auto_delete': True})
