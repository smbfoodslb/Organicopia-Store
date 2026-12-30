# Driver page: a payment that was registered while a run is out is reset to draft or cancelled (owner, 30 Dec 2026).
# The customer's entries that followed it are worked out again by "Driver page: payment registered while the run is out".
# Runs on the payment's journal entry: Odoo frees the invoice before it sets that entry to draft, but after the payment.
follow = env['ir.actions.server'].sudo().search([('name', '=', 'Driver page: payment registered while the run is out'), ('state', '=', 'code')], limit=1)
partners = records.sudo().mapped('origin_payment_id.partner_id.commercial_partner_id')
if follow and partners:
    ents = env['x_staff_entry'].sudo().search([('x_type', '=', 'cash'), ('x_run_id', '!=', False), ('x_paid_meanwhile', '>', 0.005), ('x_state', 'in', ('expected', 'rejected')), ('x_partner_id', 'in', partners.ids)])
    invs = ents.mapped('x_invoice_id') | ents.mapped('x_sale_id.order_line.invoice_lines.move_id').filtered(lambda m: m.move_type == 'out_invoice' and m.state == 'posted')
    if invs:
        follow.with_context(active_model='account.move', active_ids=invs.ids, active_id=invs.ids[0]).run()
