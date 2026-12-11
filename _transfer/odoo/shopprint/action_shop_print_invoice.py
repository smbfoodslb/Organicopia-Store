# Shop tablet: "Print invoice" (owner, 11 Dec 2026: "an option on the tablet for employees to be able to print out an
# invoice for an order that has an invoice so they don't have to wait on me"). ONE code for two server actions:
#   - on account.move  (button on the tablet's read-only invoice form): prints that invoice;
#   - on sale.order    (button on the tablet's order form): prints the order's confirmed invoices and credit notes.
# It opens the PDF the Shop user could already reach under the gear menu ("PDF without Payment", account.report_invoice);
# no accounting right changes. Draft and cancelled invoices are never printed.
# Context smb_print_check (managers only): nothing is opened; the PDF is rendered AS the Shop tablet user (33) and the
# answer says how big it is - a check that the tablet user is allowed to render it.
SHOP_USER = 33
rec = records[:1]
if not rec:
    raise UserError('Open an order or an invoice first.')
if rec._name == 'sale.order':
    invs = rec.sudo().invoice_ids
    label = rec.name
else:
    invs = rec.sudo()
    label = rec.name or 'This invoice'
invs = invs.filtered(lambda m: m.state == 'posted' and m.move_type in ('out_invoice', 'out_refund'))
if not invs:
    raise UserError('%s has no confirmed invoice yet. Ask the office to confirm the invoice first.' % label)
rep = env['ir.actions.report'].sudo().search([('report_name', '=', 'account.report_invoice')], limit=1)
if not rep:
    raise UserError('The invoice PDF is not available. Tell the office.')
if env.context.get('smb_print_check') and env.user.has_group('account.group_account_manager'):
    pdf = env['ir.actions.report'].with_user(SHOP_USER)._render_qweb_pdf(rep.report_name, invs.ids)[0]
    action = {'type': 'ir.actions.client', 'tag': 'display_notification', 'params': {'title': 'Check', 'type': 'info', 'message': '%s: %d invoice(s), PDF of %d bytes rendered as the Shop tablet user.' % (label, len(invs), len(pdf))}}
else:
    action = rep.report_action(invs.ids, config=False)
