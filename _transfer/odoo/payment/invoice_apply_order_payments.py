# Invoice posted: apply payments received on its order (SMB, 25 Dec 2026, owner). base.automation on account.move,
# when the state changes, customer invoices that are posted.
# Payments recorded from a sales order ("Payment received", field "For sales order" on the payment) that are
# confirmed and not yet applied are matched to the invoice of that order: the invoice shows as paid (or partly paid)
# without anyone doing it by hand. Only payments of the same company; nothing is created, posted or changed otherwise.
for inv in records.sudo():
    try:
        if inv.move_type != 'out_invoice' or inv.state != 'posted' or inv.payment_state in ('paid', 'in_payment', 'reversed'):
            continue
        orders = inv.invoice_line_ids.mapped('sale_line_ids.order_id')
        if not orders:
            continue
        pays = env['account.payment'].sudo().search([('x_sale_order_id', 'in', orders.ids), ('payment_type', '=', 'inbound'), ('state', 'in', ('in_process', 'paid')), ('company_id', '=', inv.company_id.id)], order='date, id')
        if not pays:
            continue
        mine = inv.line_ids.filtered(lambda l: l.account_id.account_type == 'asset_receivable' and not l.reconciled)
        theirs = pays.mapped('move_id.line_ids').filtered(lambda l: l.account_id.account_type == 'asset_receivable' and not l.reconciled and l.credit > 0)
        used = []
        for acc in mine.mapped('account_id'):
            a = mine.filtered(lambda l: l.account_id.id == acc.id)
            b = theirs.filtered(lambda l: l.account_id.id == acc.id)
            if a and b:
                (a + b).reconcile()
                used += b.mapped('payment_id.name')
        if used:
            inv.message_post(body='Payment received on the order applied automatically: %s' % ', '.join(sorted(set(n for n in used if n))), message_type='comment', subtype_xmlid='mail.mt_note')
    except Exception as e:
        log('Invoice posted: apply order payments failed on account.move %s: %s' % (inv.id, e), level='error')
