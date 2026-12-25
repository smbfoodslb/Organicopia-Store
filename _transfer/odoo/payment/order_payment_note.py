# Payment received for a sales order: say so on the order (SMB, 25 Dec 2026, owner: "there is no indication that
# the payment has been made"). base.automation on account.payment, when the state or the number changes.
# A confirmed customer payment with "For sales order" filled writes one note on that order (payment number, amount,
# journal). Nothing else is changed. The order's "Received" button (field x_advance_paid) shows the total.
for pay in records.sudo():
    try:
        order = pay.x_sale_order_id
        if not order or pay.payment_type != 'inbound' or pay.state not in ('in_process', 'paid'):
            continue
        # the payment gets its real number a moment after it is confirmed: wait for it (the rule also runs when the name changes)
        if not pay.move_id or not pay.move_id.name or pay.move_id.name == '/' or pay.name != pay.move_id.name:
            continue
        mark = 'Payment received: %s' % (pay.name or '')
        if env['mail.message'].sudo().search_count([('model', '=', 'sale.order'), ('res_id', '=', order.id), ('body', 'ilike', mark)]):
            continue
        order.message_post(body='%s, %s %.2f, %s. It will be applied to the invoice when the invoice is posted.' % (mark, pay.currency_id.name or '', pay.amount, pay.journal_id.name or ''), message_type='comment', subtype_xmlid='mail.mt_note')
    except Exception as e:
        log('Payment note on the sales order failed for account.payment %s: %s' % (pay.id, e), level='error')
