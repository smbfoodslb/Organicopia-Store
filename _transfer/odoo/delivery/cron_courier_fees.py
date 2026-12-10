# Courier fees: one DRAFT vendor bill per courier each month (owner + accountant, 10 Dec 2026). Scheduled action,
# model sale.order, run every day. Nothing is ever posted here: the accountant reviews and posts.
# Accountant's rule: the customer's invoice is marked paid in full in the selling company; the courier's fee is an
# expense of company COMPANY: Dr 62611001 Transportation & expenses on sales / Cr 46190001 (the courier as supplier).
# From the 1st of the month, for the month before: every confirmed order given to a courier with "Handed to courier"
# in that month and a courier fee above 0 is one line of that courier's bill (order, customer, date handed, fee).
# Orders handed that month with no fee entered are named in a note line, so they can be completed by hand.
# The bill is dated the last day of the month, reference "Courier fees <Month Year> - <Courier>". A courier that
# already has a bill with that reference (any state) is skipped, so nothing is drafted twice. Months before the
# system parameter smb.courier_fee.first_month (YYYY-MM) are never drafted. A courier without a contact, or missing
# accounts, gets no bill and a to-do for the action's user.
# Test only: context courier_today = 'YYYY-MM-DD' makes the action behave as if run on that day.
COMPANY = 1  # smbfoods
EXPENSE, PAYABLE = '62611001', '46190001'
today = datetime.date.today()
if env.context.get('courier_today'):
    pretend = env.context['courier_today']
    today = datetime.date(int(pretend[:4]), int(pretend[5:7]), int(pretend[8:10]))
first = today.replace(day=1)
end = first - datetime.timedelta(days=1)
start = end.replace(day=1)
first_month = env['ir.config_parameter'].sudo().get_param('smb.courier_fee.first_month') or '9999-99'
if start.strftime('%Y-%m') >= first_month:
    label = start.strftime('%B %Y')
    Acc = env['account.account'].sudo().with_company(COMPANY)
    Move = env['account.move'].sudo().with_company(COMPANY).with_context(allowed_company_ids=[COMPANY])
    journal = env['account.journal'].sudo().search([('company_id', '=', COMPANY), ('type', '=', 'purchase')], order='id', limit=1)
    exp = Acc.search([('code', '=', EXPENSE), ('company_ids', 'in', [COMPANY])], limit=1)
    pay = Acc.search([('code', '=', PAYABLE), ('company_ids', 'in', [COMPANY])], limit=1)
    orders = env['sale.order'].sudo().search([('state', '=', 'sale'), ('x_courier_id', '!=', False), ('x_courier_handed', '>=', start), ('x_courier_handed', '<=', end)], order='x_courier_handed, id')
    for courier in orders.mapped('x_courier_id'):
        mine = orders.filtered(lambda o: o.x_courier_id == courier)
        paid = mine.filtered(lambda o: o.x_courier_fee > 0.005)
        ref = 'Courier fees %s - %s' % (label, courier.x_name)
        if not paid or Move.search_count([('company_id', '=', COMPANY), ('move_type', '=', 'in_invoice'), ('ref', '=like', ref + '%')]):
            continue
        partner = courier.x_partner_id
        if not (partner and journal and exp and pay):
            first_order = mine[:1]
            if not env['mail.activity'].sudo().search_count([('res_model', '=', 'sale.order'), ('res_id', '=', first_order.id), ('summary', '=', ref + ': not drafted')]):
                first_order.activity_schedule('mail.mail_activity_data_todo', user_id=env.user.id, summary=ref + ': not drafted',
                                              note='No draft bill was made for the courier fees of %s: %s.' % (label, 'the courier has no contact' if not partner else 'the purchase journal or account %s / %s was not found' % (EXPENSE, PAYABLE)))
            continue
        lines = [(0, 0, {'name': '%s · %s · handed %s' % (o.name, o.partner_id.display_name, o.x_courier_handed.strftime('%d %b %Y')), 'quantity': 1.0, 'price_unit': o.x_courier_fee, 'account_id': exp.id, 'tax_ids': [(6, 0, [])]}) for o in paid]
        nofee = mine - paid
        if nofee:
            lines.append((0, 0, {'display_type': 'line_note', 'name': 'No courier fee entered on: %s' % ', '.join(nofee.mapped('name'))}))
        bill = Move.create({'move_type': 'in_invoice', 'company_id': COMPANY, 'journal_id': journal.id, 'partner_id': partner.id, 'invoice_date': end, 'date': end, 'ref': ref, 'invoice_line_ids': lines})
        # the courier is a supplier of expenses: 4619, not the trade payable account of the contact
        bill.line_ids.filtered(lambda l: l.display_type == 'payment_term').write({'account_id': pay.id})
