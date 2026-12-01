# Staff ledger: confirm the selected entries (owner) - SMB, 22 Nov 2026.
# A "cash received" entry with an invoice registers the customer payment through Odoo's own Register Payment wizard,
# in the invoice's company and its Cash or Whish journal, dated like the entry - so the invoice is paid (fully or
# partly) and the commission line follows. Without an invoice the entry is only confirmed.
# An amount above the invoice is allowed: see below.
JOURNALS = {(3, 'cash'): 36, (3, 'whish'): 49, (1, 'cash'): 35, (1, 'whish'): 51}
for r in records:
    if r.x_state != 'review':
        continue
    # An invoice of the other company (smbfoods while only SMBF is ticked, or the reverse) cannot be read with the
    # companies ticked on screen: work as if both were ticked, which the owner may do anyway (owner, 25 Nov 2026).
    comp = r.sudo().x_invoice_id.company_id or r.sudo().x_sale_id.company_id
    cids = list(env.context.get('allowed_company_ids', []))
    if comp and comp.id not in cids:
        r = r.with_context(allowed_company_ids=cids + [comp.id])
        env = r.env
    if r.x_type == 'cash' and not r.x_invoice_id and r.x_sale_id:
        # collected at delivery before the order was invoiced: take the order's open invoice now (owner, 24 Nov 2026)
        found = r.x_sale_id.sudo().order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice' and m.amount_residual > 0.005).sorted('id')[:1]
        if not found:
            raise UserError('%s: order %s has no open invoice. Invoice the order first, or choose the invoice on the entry (or empty "Order" to confirm it without a payment).' % (r.x_name, r.x_sale_id.name))
        r.write({'x_invoice_id': found.id, 'x_company_id': found.company_id.id})
    if r.x_type == 'cash' and r.x_invoice_id and not r.x_payment_id:
        inv = r.x_invoice_id
        amt = round(-r.x_amount, 2)
        if amt <= 0:
            raise UserError('%s: the amount must be positive.' % r.x_name)
        if inv.amount_residual < 0.005:
            raise UserError('%s: %s has nothing open any more. Choose another invoice on the entry.' % (r.x_name, inv.name))
        # More than the invoice: the customer is paying off a balance. One payment for the whole amount; the invoice
        # is paid and the rest is applied below (owner, 24 Nov 2026).
        extra = round(amt - inv.amount_residual, 2)
        # 1 Dec 2026 (owner): one stop of a delivery run can hold two orders of the same customer, one per company, and
        # the driver may have put all the cash on one of them. What is above this invoice first goes to the customer's
        # other order(s) of the SAME run in the OTHER company that were left "not collected" / "to collect": each gets
        # its own payment in its own company and its entry is confirmed with that amount. Only what is still left
        # after that follows the older rule below (other unpaid invoices of this company).
        sibs = []
        if extra > 0.005 and r.x_run_id:
            for s in env['x_staff_entry'].sudo().search([('x_run_id', '=', r.x_run_id.id), ('x_type', '=', 'cash'), ('id', '!=', r.id), ('x_state', 'in', ('rejected', 'expected')), ('x_invoice_id', '!=', False), ('x_payment_id', '=', False)], order='id'):
                oinv = s.x_invoice_id.sudo()
                if oinv.company_id == inv.company_id or oinv.commercial_partner_id != inv.commercial_partner_id or oinv.state != 'posted' or oinv.amount_residual < 0.005:
                    continue
                take = round(min(extra, oinv.amount_residual), 2)
                if take <= 0.005:
                    continue
                if not JOURNALS.get((oinv.company_id.id, r.x_method or 'cash')):
                    continue
                sibs.append((s, oinv, take))
                extra = round(extra - take, 2)
            if sibs:
                amt = round(amt - sum(x[2] for x in sibs), 2)
                r.write({'x_amount': -amt, 'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Entered as %.2f on this order; split with the same stop\'s other order: %s.' % (r.x_input, ', '.join('%.2f on %s' % (x[2], x[1].name) for x in sibs))})
        was_open = inv.amount_residual
        journal = JOURNALS.get((inv.company_id.id, r.x_method or 'cash'))
        if not journal:
            raise UserError('No cash journal is set for %s.' % inv.company_id.name)
        ctx = dict(env.context, active_model='account.move', active_ids=inv.ids, active_id=inv.id, allowed_company_ids=[inv.company_id.id] + [c for c in env.context.get('allowed_company_ids', []) if c != inv.company_id.id])
        wiz = env['account.payment.register'].with_context(ctx).create({'amount': amt, 'journal_id': journal, 'payment_date': r.x_date})
        pay = wiz._create_payments()
        r.write({'x_payment_id': pay[:1].id})
        for s, oinv, take in sibs:
            others_co = [c for c in env.context.get('allowed_company_ids', []) if c != oinv.company_id.id]
            ctx2 = dict(env.context, active_model='account.move', active_ids=oinv.ids, active_id=oinv.id, allowed_company_ids=[oinv.company_id.id] + others_co)
            wiz2 = env['account.payment.register'].with_context(ctx2).create({'amount': take, 'journal_id': JOURNALS[(oinv.company_id.id, r.x_method or 'cash')], 'payment_date': r.x_date})
            pay2 = wiz2._create_payments()
            vals2 = {'x_payment_id': pay2[:1].id, 'x_input': take, 'x_amount': -take, 'x_date': r.x_date, 'x_method': r.x_method or 'cash', 'x_state': 'confirmed',
                     'x_name': (s.x_name or '').replace('Not collected:', 'Cash received:').replace('To collect:', 'Cash received:'),
                     'x_note': ('%s\n' % s.x_note if s.x_note else '') + 'Split from the cash entered on %s at the same stop (%.2f in all).' % (inv.name, r.x_input)}
            if r.x_run_id.sudo().x_handover == 'owner':
                vals2.update({'x_who': False, 'x_employee_id': False})
                vals2['x_note'] += '\nHanded to Mustafa by the driver: on nobody\'s statement.'
            else:
                vals2.update({'x_who': r.x_who, 'x_employee_id': r.x_employee_id.id})
            s.sudo().write(vals2)
        if extra > 0.005:
            # the rest goes to the customer's other unpaid invoices in the same company (owner, 24 Nov 2026);
            # anything still left stays on the customer account
            credit = pay.sudo().move_id.line_ids.filtered(lambda l: l.account_id.account_type == 'asset_receivable')
            others = env['account.move'].sudo().search([('move_type', '=', 'out_invoice'), ('state', '=', 'posted'), ('payment_state', 'in', ('not_paid', 'partial')),
                ('commercial_partner_id', '=', inv.commercial_partner_id.id), ('company_id', '=', inv.company_id.id), ('id', '!=', inv.id)], order='invoice_date, id')
            # When the extra is exactly what one unpaid invoice has open, that is the invoice the customer was paying:
            # it goes first. Otherwise oldest first (owner, 25 Nov 2026).
            exact = others.filtered(lambda o: abs(o.amount_residual - extra) < 0.005)[:1]
            others = exact + (others - exact)
            used = []
            for other in others:
                line = credit.filtered(lambda l: not l.reconciled)[:1]
                if not line:
                    break
                before = other.amount_residual
                other.with_context(ctx).js_assign_outstanding_line(line.id)
                if before - other.amount_residual > 0.005:
                    used.append('%.2f on %s' % (before - other.amount_residual, other.name))
            left = round(-sum(credit.mapped('amount_residual')), 2)
            text = 'Paid %.2f, %s had %.2f open. The extra %.2f: %s%s' % (amt, inv.name, was_open, extra, ', '.join(used) or 'no other unpaid invoice',
                ('; %.2f is left on the customer account.' % left) if left > 0.005 else '.')
            r.write({'x_note': ('%s\n' % r.x_note if r.x_note else '') + text})
    # The driver said on the stop list that he handed this run's cash to the owner: the owner confirming is the owner
    # accepting it, so the entry leaves the driver's statement (owner, 25 Nov 2026).
    if r.x_type == 'cash' and r.x_run_id and r.x_run_id.sudo().x_handover == 'owner' and r.x_who:
        r.write({'x_who': False, 'x_employee_id': False, 'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Handed to Mustafa by the driver: on nobody\'s statement.'})
    r.write({'x_state': 'confirmed'})