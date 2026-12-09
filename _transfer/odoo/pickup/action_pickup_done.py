# "Yes, picked up" on the hand-over question (x_pickup_done) - owner, 9 Dec 2026. Runs on x_pickup_done.
# 1. the order's open delivery is validated exactly as the Validate button would, only when it is clean (ready in
#    stock, full quantities, lots); anything else is refused and nothing is kept;
# 2. the answer about the money: paid in cash -> one "Customer money received" entry in the staff ledger for that
#    order, to review by the owner like the cash of a delivery, on the statement of who received it (Melissa 5,
#    Nabila 6, Serge 7); received by Mustafa -> the same entry on nobody's statement, it only serves to register the
#    payment; paid by Whish -> a to-do for the owner on the order (Whish goes to him directly); not paid / paid before
#    -> a line on the order. No payment is registered here: the owner confirms the ledger entry as always.
# The Shop user only reads orders and deliveries, so this runs with sudo; who tapped it is written on the order.
NAMES = {'owner': 'Mustafa', '5': 'Melissa', '6': 'Nabila', '7': 'Serge'}
for h in records:
    if h.x_state == 'done':
        continue
    o = h.x_order_id.sudo()
    if not o or o.state != 'sale' or o.x_delivered_by != 'pickup':
        raise UserError('"Picked up" is only for a confirmed pick-up order.')
    if not h.x_paid:
        raise UserError('Did the customer pay? Choose an answer.')
    if h.x_paid == 'cash':
        if h.x_amount <= 0:
            raise UserError('Enter the amount the customer paid.')
        if not h.x_who:
            raise UserError('Choose who received the money.')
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
    now = datetime.datetime.now()
    today = (now + datetime.timedelta(hours=3 if 4 <= now.month <= 10 else 2)).date()
    money = ''
    if h.x_paid == 'cash':
        vals = {'x_type': 'cash', 'x_sale_id': o.id, 'x_input': round(h.x_amount, 2), 'x_date': today, 'x_state': 'review',
                'x_note': 'Paid at pick-up in the shop, received by %s. Marked on the shop tablet.' % NAMES.get(h.x_who, h.x_who)}
        if h.x_who != 'owner':
            vals['x_who'] = h.x_who
        entry = env['x_staff_entry'].sudo().with_context(smb_owner_cash=(h.x_who == 'owner')).create(vals)
        money = 'Paid in cash: $%.2f, received by %s (staff ledger entry to review).' % (h.x_amount, NAMES.get(h.x_who, h.x_who))
    elif h.x_paid == 'whish':
        money = 'The customer pays by Whish%s.' % (': $%.2f' % h.x_due if h.x_due > 0.005 else '')
        o.activity_schedule('mail.mail_activity_data_todo', user_id=6, summary='Whish payment to check: %s (picked up)' % o.name, note='%s was picked up; the shop was told the customer pays by Whish%s. Register the payment when it arrives.' % (o.name, ' ($%.2f)' % h.x_due if h.x_due > 0.005 else ''))
    elif h.x_paid == 'no':
        money = 'NOT paid at pick-up%s.' % (': $%.2f still open' % h.x_due if h.x_due > 0.005 else '')
        if h.x_due > 0.005:
            o.activity_schedule('mail.mail_activity_data_todo', user_id=6, summary='Not paid at pick-up: %s' % o.name, note='%s was picked up without payment ($%.2f open).%s' % (o.name, h.x_due, (' Note from the shop: %s' % h.x_note) if h.x_note else ''))
    else:
        money = 'Nothing to collect (paid before, or on account).'
    o.message_post(body='Picked up by the customer: marked on the shop tablet (%s). Delivery %s validated. %s%s' % (env.user.name, ', '.join(picks.mapped('name')), money, (' Note: %s' % h.x_note) if h.x_note else ''))
    h.sudo().write({'x_state': 'done'})
action = {'type': 'ir.actions.act_window_close'}
