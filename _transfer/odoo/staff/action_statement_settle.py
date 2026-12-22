# Staff statement (owner): settle everything shown for this employee in one step - SMB, 22 Nov 2026.
# Refuses while entries are waiting for review, so commission is never settled without the expenses and the cash.
# 5 Dec 2026 (owner): part settlement. "Pay now (part)" on the statement: everything shown is still squared up, but only
# that amount changes hands; the difference is carried forward as one confirmed "Other" entry dated today, the first line
# of the next statement. Empty or 0 = settle everything, as before. No journal entry for it.
build = env['ir.actions.server'].sudo().search([('name', '=', 'Staff statement: build')], limit=1)
for st in records:
    emp = st.sudo().x_employee_id  # sudo: the employee belongs to smbfoods and is not readable with only SMBF ticked
    emp_id = emp.id
    E = env['x_staff_entry'].sudo()
    L = env['x_commission_line'].sudo()
    # 3 Dec 2026 (owner): "Settle now" squares up everything to date (there is no period), so it is refused, with one pop-up
    # naming what is open, while this employee still has open entries:
    #   - entries waiting for the owner's review
    # 22 Dec 2026 (owner): cash still "to collect" on a delivery run no longer blocks. Those lines are not on the statement and are
    # never settled here (only confirmed entries are); once the driver reports the cash they show on the next statement.
    #   - cash the driver says he handed to Melissa that she has not accepted yet on the tablet: until she does it sits on
    #     the driver's statement, and a settled entry can no longer move to hers. Blocks the driver, and Melissa herself.
    today = datetime.date.today()
    money = lambda v: '$%.2f' % abs(v or 0.0)
    problems = []
    review = E.search([('x_employee_id', '=', emp_id), ('x_state', '=', 'review')], order='x_date, id')
    if review:
        problems.append('%d waiting for your review (Entries: confirm or reject):\n%s' % (len(review), '\n'.join(['   - %s, %s' % (r.x_name or '', money(r.x_amount or r.x_input)) for r in review[:6]]) + ('\n   ...' if len(review) > 6 else '')))
    transit = E.search([('x_type', '=', 'cash'), ('x_state', 'in', ('review', 'confirmed')), ('x_settled', '=', False), ('x_run_id.x_handover', '=', 'wait5')], order='x_date, id')
    if emp_id != 5:
        transit = transit.filtered(lambda r: r.x_employee_id.id == emp_id)
    if transit:
        problems.append('%d handed to Melissa by the driver, not accepted by her yet (she accepts the run on the shop tablet with her PIN):\n%s' % (len(transit), '\n'.join(['   - %s, %s' % (r.x_name or '', money(r.x_amount or r.x_input)) for r in transit[:6]]) + ('\n   ...' if len(transit) > 6 else '')))
    if problems:
        raise UserError('%s cannot be settled yet. Open entries:\n\n%s\n\nSettle again once these are cleared.' % (emp.name, '\n\n'.join(problems)))
    com = L.search([('x_employee_id', '=', emp_id), ('x_settled', '=', False)])
    ent = E.search([('x_employee_id', '=', emp_id), ('x_state', '=', 'confirmed'), ('x_settled', '=', False)])
    if not com and not ent:
        raise UserError('Nothing to settle for %s.' % emp.name)
    c = round(sum(com.mapped('x_commission')), 2)
    e = round(sum(ent.mapped('x_amount')), 2)
    net = round(c + e, 2)
    pay = round(abs(st.x_pay or 0.0), 2)
    if pay and pay >= abs(net) - 0.004:
        pay = 0.0  # the whole net or more: a full settlement
    carried = 0.0
    if pay:
        if abs(net) < 0.005:
            raise UserError('The net is $0.00: there is nothing to pay in part. Empty "Pay now (part)" and settle.')
        carried = round(abs(net) - pay, 2) * (1 if net > 0 else -1)
    note = '%d commission line(s), %d ledger entr%s' % (len(com), len(ent), 'y' if len(ent) == 1 else 'ies')
    if pay:
        note += '; %s paid, %s carried forward' % (money(pay), money(carried))
    s = env['x_staff_settlement'].sudo().create({'x_name': '%s - %s' % (emp.name, today.strftime('%d %b %Y')), 'x_date': today, 'x_employee_id': emp_id, 'x_commission': c, 'x_entries': e, 'x_net': net,
        'x_paid': pay * (1 if net > 0 else -1) if pay else net, 'x_carried': carried, 'x_note': note})
    com.write({'x_settled': True, 'x_settled_date': today, 'x_settlement_id': s.id})
    ent.write({'x_settled': True, 'x_settled_date': today, 'x_settlement_id': s.id})
    if carried:
        # + the company still owes the employee, - the employee still holds company money
        E.create({'x_who': str(emp_id), 'x_employee_id': emp_id, 'x_type': 'other', 'x_state': 'confirmed', 'x_date': today, 'x_amount': carried,
                  'x_desc': 'Balance carried forward from the settlement of %s (net %s, %s paid)' % (today.strftime('%d %b %Y'), money(net), money(pay))})
    st.sudo().write({'x_pay': 0.0})
    build.with_context(statement_employee=emp_id, statement_model='x_staff_statement', statement_res_id=st.id).run()