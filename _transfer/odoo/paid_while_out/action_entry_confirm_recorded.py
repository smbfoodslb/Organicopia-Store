# Staff ledger: confirm a cash entry whose payment is ALREADY recorded in Accounting (owner) - SMB, 24 Nov 2026.
# For customers who want the payment receipt before the delivery: the owner records the payment ahead, not linked to
# any invoice (so the planner still says "collect" and the driver gets his entry). This button creates NO payment:
# it takes that recorded payment, applies it to the entry's invoice, then any rest to the customer's oldest unpaid
# invoices in the same company, and confirms the entry for the driver's statement.
# 14 Dec 2026 (owner): an entry with no invoice (a pick-up stop) finds the customer's recorded payment itself, and a
# payment the owner already applied to invoices is only linked: the entry is confirmed and Accounting is not touched.
def unapplied(p):
    return round(-sum(p.sudo().move_id.line_ids.filtered(lambda l: l.account_id.account_type == 'asset_receivable').mapped('amount_residual')), 2)
for r in records:
    if r.x_state != 'review' or r.x_type != 'cash':
        continue
    # An invoice of the other company (smbfoods while only SMBF is ticked, or the reverse) cannot be read with the
    # companies ticked on screen: work as if both were ticked, which the owner may do anyway (owner, 25 Nov 2026).
    comp = r.sudo().x_invoice_id.company_id or r.sudo().x_sale_id.company_id
    cids = list(env.context.get('allowed_company_ids', []))
    if comp and comp.id not in cids:
        r = r.with_context(allowed_company_ids=cids + [comp.id])
        env = r.env
    amt = round(-r.x_amount, 2)
    if amt <= 0:
        raise UserError('%s: the amount must be positive.' % r.x_name)
    inv = r.x_invoice_id
    if not inv and r.x_sale_id:
        inv = r.x_sale_id.sudo().order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice' and m.amount_residual > 0.005).sorted('id')[:1]
    partner = inv.commercial_partner_id if inv else r.x_partner_id.sudo().commercial_partner_id
    if not partner:
        raise UserError('%s: choose the customer (or the invoice) on the entry first.' % r.x_name)
    pay = r.x_payment_id.sudo()
    # 30 Dec 2026 (owner): the entry's invoice was already paid, by a payment of the same amount registered on it (e.g. while
    # the driver was still out): that payment is found here and only linked below, Accounting is not touched
    if not pay and (r.x_invoice_id or r.x_sale_id):
        docs = r.x_invoice_id.sudo() or r.x_sale_id.sudo().order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted' and m.move_type == 'out_invoice')
        if docs and sum(docs.mapped('amount_residual')) < 0.005:
            linked = env['x_staff_entry'].sudo().search([('x_payment_id', '!=', False), ('id', '!=', r.id)]).mapped('x_payment_id').ids
            onit = docs.line_ids.matched_credit_ids.credit_move_id.move_id.origin_payment_id.filtered(lambda p: p.state in ('in_process', 'paid'))
            same = onit.filtered(lambda p: abs(p.amount - amt) < 0.005 and p.id not in linked).sorted('id', reverse=True)[:1]
            if same:
                pay = same
            elif onit:
                raise UserError('%s: %s is already paid, but not by a free payment of %.2f: %s. If it is the same money, choose that payment in the "Payment" field of the entry and press this button again.' % (
                    r.x_name, ', '.join(docs.mapped('name')), amt, ', '.join('%s (%.2f, %s%s)' % (p.name, p.amount, p.date.strftime('%d %b %Y'), ', linked to another entry' if p.id in linked else '') for p in onit)))
    if not inv:
        if not pay:
            taken = env['x_staff_entry'].sudo().search([('x_payment_id', '!=', False), ('id', '!=', r.id)]).mapped('x_payment_id').ids
            found = env['account.payment'].sudo().search([('partner_id.commercial_partner_id', '=', partner.id), ('payment_type', '=', 'inbound'),
                ('state', 'in', ('in_process', 'paid')), ('id', 'not in', taken)], order='date desc, id desc')
            exact = found.filtered(lambda p: abs(p.amount - amt) < 0.005)
            if len(exact) == 1:
                pay = exact
            elif not exact:
                raise UserError('%s: %s has no recorded payment of %.2f in Accounting. Use "Confirm and register payment" to record it now.' % (r.x_name, partner.name, amt))
            else:
                raise UserError('%s: choose the payment in the "Payment" field of the entry, then press this button again. Payments of %s for %.2f: %s.' % (
                    r.x_name, partner.name, amt, ', '.join('%s (%s, %s)' % (p.name, p.date.strftime('%d %b %Y'), p.company_id.name) for p in exact)))
        elif pay.partner_id.commercial_partner_id != partner:
            raise UserError('%s: payment %s is not from %s.' % (r.x_name, pay.name, partner.name))
        if pay.state not in ('in_process', 'paid'):
            raise UserError('%s: payment %s is not confirmed.' % (r.x_name, pay.name))
        if abs(pay.amount - amt) > 0.005:
            raise UserError('%s: the driver received %.2f but payment %s is %.2f. Correct the payment in Accounting (Reset to Draft, change the amount, Confirm), then press this button again.' % (r.x_name, amt, pay.name, pay.amount))
        if unapplied(pay) > 0.005:
            # money not yet applied: it goes to the customer's unpaid invoice with exactly that amount open, else the
            # oldest unpaid invoice of the payment's company, then the rule below
            unpaid = env['account.move'].sudo().search([('move_type', '=', 'out_invoice'), ('state', '=', 'posted'), ('payment_state', 'in', ('not_paid', 'partial')),
                ('commercial_partner_id', '=', partner.id), ('company_id', '=', pay.company_id.id)], order='invoice_date, id')
            inv = unpaid.filtered(lambda o: abs(o.amount_residual - unapplied(pay)) < 0.005)[:1] or unpaid[:1]
    if pay and unapplied(pay) < 0.005:
        # already applied by the owner: link it and confirm, nothing changes in Accounting
        applied = pay.move_id.line_ids.filtered(lambda l: l.account_id.account_type == 'asset_receivable').matched_debit_ids.debit_move_id.move_id
        if pay.journal_id.id in (49, 51) and r.x_who:
            # 30 Dec 2026: paid by Whish, straight to the owner: the driver holds nothing
            r.write({'x_who': False, 'x_employee_id': False, 'x_method': 'whish', 'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Paid by Whish: on nobody\'s statement.'})
        elif r.x_type == 'cash' and r.x_run_id and r.x_run_id.sudo().x_handover == 'owner' and r.x_who:
            r.write({'x_who': False, 'x_employee_id': False, 'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Handed to Mustafa by the driver: on nobody\'s statement.'})
        vals = {'x_payment_id': pay.id, 'x_company_id': pay.company_id.id, 'x_state': 'confirmed',
            'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Payment %s (%.2f) was already recorded and applied (%s): linked, nothing changed in Accounting.' % (pay.name, pay.amount, ', '.join(applied.mapped('name')) or 'no invoice')}
        if not r.x_invoice_id and len(applied) == 1:
            vals['x_invoice_id'] = applied.id
        r.sudo().write(vals)
        continue
    if not inv:
        raise UserError('%s: %s has no unpaid invoice in %s to apply payment %s to.' % (r.x_name, partner.name, pay.company_id.name, pay.name))
    if not pay:
        found = env['account.payment'].sudo().search([('partner_id.commercial_partner_id', '=', partner.id), ('company_id', '=', inv.company_id.id), ('payment_type', '=', 'inbound'), ('state', 'in', ('in_process', 'paid'))], order='date desc, id desc')
        found = found.filtered(lambda p: unapplied(p) > 0.005)
        exact = found.filtered(lambda p: abs(p.amount - amt) < 0.005)
        if len(exact) == 1:
            pay = exact
        elif len(found) == 1:
            pay = found  # the only candidate: a different amount is reported just below
        elif not found:
            raise UserError('%s: %s has no recorded payment with money not yet applied in %s. Record the payment first, or use "Confirm and register payment".' % (r.x_name, partner.name, inv.company_id.name))
        else:
            raise UserError('%s: choose the payment in the "Payment" field of the entry, then press this button again. Payments of %s with money not yet applied: %s.' % (
                r.x_name, partner.name, ', '.join('%s (%.2f, %.2f not applied)' % (p.name, p.amount, unapplied(p)) for p in found)))
    elif r.x_invoice_id or r.x_sale_id:
        if pay.partner_id.commercial_partner_id != partner or pay.company_id != inv.company_id:
            raise UserError('%s: payment %s is not from %s in %s.' % (r.x_name, pay.name, partner.name, inv.company_id.name))
        if pay.state not in ('in_process', 'paid'):
            raise UserError('%s: payment %s is not confirmed.' % (r.x_name, pay.name))
    if abs(pay.amount - amt) > 0.005:
        raise UserError('%s: the driver received %.2f but payment %s is %.2f. Correct the payment in Accounting (Reset to Draft, change the amount, Confirm), then press this button again.' % (r.x_name, amt, pay.name, pay.amount))
    credit = pay.move_id.line_ids.filtered(lambda l: l.account_id.account_type == 'asset_receivable')
    ctx = dict(env.context, allowed_company_ids=[inv.company_id.id] + [c for c in env.context.get('allowed_company_ids', []) if c != inv.company_id.id])
    others = env['account.move'].sudo().search([('move_type', '=', 'out_invoice'), ('state', '=', 'posted'), ('payment_state', 'in', ('not_paid', 'partial')),
        ('commercial_partner_id', '=', partner.id), ('company_id', '=', inv.company_id.id), ('id', '!=', inv.id)], order='invoice_date, id')
    # the rest after the entry's invoice: an unpaid invoice with exactly that amount open goes first, else oldest first
    rest = round(unapplied(pay) - inv.amount_residual, 2)
    exact = others.filtered(lambda o: abs(o.amount_residual - rest) < 0.005)[:1] if rest > 0.005 else others[:0]
    others = exact + (others - exact)
    used = []
    for target in [inv.sudo()] + [o for o in others]:
        line = credit.filtered(lambda l: not l.reconciled)[:1]
        if not line:
            break
        before = target.amount_residual
        if before < 0.005:
            continue
        target.with_context(ctx).js_assign_outstanding_line(line.id)
        if before - target.amount_residual > 0.005:
            used.append('%.2f on %s' % (before - target.amount_residual, target.name))
    left = unapplied(pay)
    text = 'Payment %s (%.2f) was already recorded; applied: %s%s' % (pay.name, pay.amount, ', '.join(used) or 'nothing',
        ('; %.2f is left on the customer account.' % left) if left > 0.005 else '.')
    # The driver said on the stop list that he handed this run's cash to the owner: the owner confirming is the owner
    # accepting it, so the entry leaves the driver's statement (owner, 25 Nov 2026).
    if r.x_type == 'cash' and r.x_run_id and r.x_run_id.sudo().x_handover == 'owner' and r.x_who:
        r.write({'x_who': False, 'x_employee_id': False, 'x_note': ('%s\n' % r.x_note if r.x_note else '') + 'Handed to Mustafa by the driver: on nobody\'s statement.'})
    r.write({'x_payment_id': pay.id, 'x_invoice_id': inv.id, 'x_company_id': inv.company_id.id, 'x_note': ('%s\n' % r.x_note if r.x_note else '') + text, 'x_state': 'confirmed'})
