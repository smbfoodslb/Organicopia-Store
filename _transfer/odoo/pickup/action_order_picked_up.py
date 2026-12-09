# "Picked up" on the shop tablet (owner, 9 Dec 2026: "a button on that order that states Picked up ... gets validated as
# well without my approval"; "it should ask did the customer pay ... Who received the money?"). Server action on
# sale.order, for confirmed orders with "Delivered by" = Pick Up. It checks that the delivery can be validated (ready in
# stock, full quantities, lots) and opens the hand-over question (x_pickup_done, a small form in a dialog): did the
# customer pay, how much, who received the money. Nothing is validated here; "Yes, picked up" on that form does it
# (action_pickup_done.py). The Shop user only reads sales orders, so the checks run with sudo.
order = records[:1]
o = order.sudo()
if not o or o.state != 'sale' or o.x_delivered_by != 'pickup':
    raise UserError('"Picked up" is only for a confirmed pick-up order.')
picks = o.picking_ids.filtered(lambda p: p.picking_type_code == 'outgoing' and p.state not in ('done', 'cancel'))
if not picks:
    raise UserError('%s has nothing left to hand over.' % o.name)
for pk in picks:
    if pk.state != 'assigned':
        raise UserError('%s is not ready in stock yet, so it cannot be marked picked up. Tell Mustafa.' % pk.name)
    for move in pk.move_ids:
        if move.state == 'cancel':
            continue
        if abs(move.quantity - move.product_uom_qty) > 0.0001:
            raise UserError('%s: the quantity of %s is short. Tell Mustafa.' % (pk.name, move.product_id.default_code or move.product_id.name))
        if move.has_tracking != 'none' and (not move.move_line_ids or any(not l.lot_id for l in move.move_line_ids)):
            raise UserError('%s: the lot of %s is missing. Tell Mustafa.' % (pk.name, move.product_id.default_code or move.product_id.name))
mode = o.x_collect or ('collect' if o.pricelist_id.id in (27,) else 'account')
invoiced = o.order_line.invoice_lines.move_id.filtered(lambda mv: mv.state == 'posted')
due = o.x_amount_open if invoiced else o.amount_total
if o.x_collect_amount > 0.005 and mode != 'account':
    due = o.x_collect_amount
due = round(max(due, 0.0), 2)
paid = 'before' if (mode == 'account' or due < 0.005) else ('whish' if mode == 'whish' else False)
ctx = {'default_x_order_id': o.id, 'default_x_name': 'Pick-up %s' % o.name, 'default_x_due': due, 'default_x_amount': due if not paid else 0.0,
       'default_x_customer': o.partner_id.display_name, 'default_x_state': 'draft'}
if paid:
    ctx['default_x_paid'] = paid
action = {'type': 'ir.actions.act_window', 'name': 'Are you sure the order was picked up?', 'res_model': 'x_pickup_done', 'view_mode': 'form', 'views': [(False, 'form')], 'target': 'new', 'context': ctx}
