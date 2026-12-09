# "Mark Ready" (owner, 8 Dec 2026): staff tap it on the shop tablet when an order is packed; the owner sees the time
# in the "Ready" column of Sales Orders, on the order, and in the delivery planner. One tap, no name asked.
# The Shop user only reads sales orders, so the write is done with sudo.
# 9 Dec 2026 (owner: "when ready is clicked, a customer receives a message that their order is ready for pickup and
# sends them our location"): for a PICK-UP order ("Delivered by" = Pick Up) the customer is told by WhatsApp, once per
# order (x_pickup_told), with the approved template order_ready_pickup from the Organicopia number (whatsapp.account 3);
# the shop's map link and the pick-up hours are part of the template text, the sentence about the money is filled in here. Same rule as the delivery-location message for who is written to:
# retail orders only (placed on the Organicopia site, or entered by staff for a person, never the wholesale price
# list 24, never our own companies), so Toters and company pick-ups get nothing. Nothing is sent while the template is
# not approved, when the customer has no phone, or to an order already handed over; the order is marked Ready anyway.
OWN = env['res.company'].sudo().search([]).mapped('partner_id').ids
for order in records:
    if order.state != 'sale':
        raise UserError('Only a confirmed order can be marked Ready.')
    if not order.x_ready_at:
        order.sudo().write({'x_ready_at': datetime.datetime.now()})
    o = order.sudo()
    if 'x_pickup_told' not in o._fields or o.x_delivered_by != 'pickup' or o.x_pickup_told or o.delivery_status == 'full':
        continue
    com = o.partner_id.commercial_partner_id
    retail = (o.website_id.id == 1 or (not o.website_id and not com.is_company)) and o.pricelist_id.id != 24
    if not retail or com.id in OWN or not o.partner_id.phone:
        continue
    tpl = env['whatsapp.template'].sudo().search([('template_name', '=', 'order_ready_pickup'), ('status', '=', 'approved'), ('wa_account_id', '=', 3)], limit=1)
    if not tpl:
        o.message_post(body='Marked Ready. The "ready for pickup" WhatsApp was not sent: its template is not approved yet.')
        continue
    # the sentence about the money (the template's third variable), worked out like the amount to collect of a delivery:
    # on account -> nothing to pay at the shop; Whish -> the amount, by Whish; otherwise the amount still open
    mode = o.x_collect or ('collect' if o.pricelist_id.id in (27,) else 'account')
    invoiced = o.order_line.invoice_lines.move_id.filtered(lambda mv: mv.state == 'posted')
    due = o.x_amount_open if invoiced else o.amount_total
    if o.x_collect_amount > 0.005 and mode != 'account':
        due = o.x_collect_amount
    if mode == 'account':
        money = 'Nothing to pay at pickup: it is on your account.'
    elif due < 0.005:
        money = 'Your order is already paid.'
    elif mode == 'whish':
        money = 'Amount to pay by Whish: $%.2f.' % due
    else:
        money = 'Amount to pay at pickup: $%.2f.' % due
    if env.context.get('smb_ready_dry'):
        o.write({'x_pickup_told': datetime.datetime.now()})
        o.message_post(body='(dry run) WhatsApp "%s" would be sent to %s. Money line: %s' % (tpl.name, o.partner_id.phone, money))
        continue
    try:
        env['whatsapp.composer'].sudo().with_context(active_model='sale.order', active_id=o.id).create({'res_model': 'sale.order', 'res_ids': str([o.id]), 'wa_template_id': tpl.id, 'phone': o.partner_id.phone, 'free_text_1': money}).action_send_whatsapp_template()
        o.write({'x_pickup_told': datetime.datetime.now()})
    except Exception as e:
        o.message_post(body='The "ready for pickup" WhatsApp could not be sent: %s' % str(e)[:200])
