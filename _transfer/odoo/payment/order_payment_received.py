# "Payment received" on a sales order (SMB, 25 Dec 2026, owner): a customer paid before the invoice exists.
# Button on the order -> opens a NEW customer payment, filled in (customer, what is still unpaid on the order, memo =
# the order number, "For sales order" = this order; the company's Whish journal when the order says "Whish, do not
# collect"). The user checks the journal and presses Confirm: nothing is recorded before that.
# When the order's invoice is posted later, "Invoice posted: apply payments received on its order"
# (invoice_apply_order_payments.py) applies the payment to it.
# System parameter smb.order_payment.whish_journals = "<company id>:<journal id>;..." (SMBF: Whish, smbfoods: Whish OG).
order = record
if not order or len(records) != 1:
    raise UserError('Open one sales order first.')
if order.state == 'cancel':
    raise UserError('This order is cancelled.')
open_inv = order.invoice_ids.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice' and m.payment_state not in ('paid', 'in_payment', 'reversed'))
if open_inv:
    raise UserError('This order already has an invoice (%s). Register the payment on the invoice (Pay button).' % ', '.join(open_inv.mapped('name')))
P = env['account.payment'].sudo()
had = sum(P.search([('x_sale_order_id', '=', order.id), ('state', 'not in', ('canceled', 'rejected'))]).mapped('amount'))
left = round(order.amount_total - had, 2)
if left <= 0:
    raise UserError('Payments of %.2f are already recorded for %s (order total %.2f).' % (had, order.name, order.amount_total))
ctx = {
    'default_payment_type': 'inbound',
    'default_partner_type': 'customer',
    'default_partner_id': order.partner_invoice_id.id,
    'default_amount': left,
    'default_currency_id': order.currency_id.id,
    'default_memo': order.name,
    'default_x_sale_order_id': order.id,
    'default_company_id': order.company_id.id,
    'default_x_apply_oldest': False,  # this money is for this order, not for the customer's oldest invoices
}
if order.x_collect == 'whish':
    for part in (env['ir.config_parameter'].sudo().get_param('smb.order_payment.whish_journals') or '').split(';'):
        bits = part.split(':')
        if len(bits) == 2 and bits[0].strip() == str(order.company_id.id) and bits[1].strip().isdigit():
            ctx['default_journal_id'] = int(bits[1])
action = {
    'type': 'ir.actions.act_window',
    'name': 'Payment received for %s' % order.name,
    'res_model': 'account.payment',
    'view_mode': 'form',
    'views': [(False, 'form')],
    'target': 'current',
    'context': ctx,
}
