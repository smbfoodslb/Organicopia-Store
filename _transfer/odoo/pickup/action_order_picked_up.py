# "Picked up" on the shop tablet (owner, 9 Dec 2026: "a button on that order that states Picked up with a confirmation
# ... and when confirmed, gets validated as well without my approval"). Server action on sale.order, for confirmed
# orders with "Delivered by" = Pick Up. It validates the order's open delivery exactly as the Validate button would,
# but only when it is clean: ready in stock, every line at its full quantity, every tracked line with its lot. Anything
# else is refused with the reason, and nothing is validated. The Shop user only reads sales orders and deliveries, so
# this runs with sudo; who tapped it is written on the order. Touches no invoice and no payment.
for order in records:
    o = order.sudo()
    if o.state != 'sale' or o.x_delivered_by != 'pickup':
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
    for pk in picks:
        res = pk.with_company(pk.company_id).with_context(skip_backorder=True, skip_sms=True, button_validate_picking_ids=pk.ids).button_validate()
        if not (res is True and pk.state == 'done'):
            raise UserError('%s could not be validated automatically. Tell Mustafa.' % pk.name)
    o.message_post(body='Picked up by the customer: marked on the shop tablet (%s). Delivery %s validated.' % (env.user.name, ', '.join(picks.mapped('name'))))
