# Staff statement (owner): settle everything shown for this employee in one step - SMB, 22 Nov 2026.
# Refuses while entries are waiting for review, so commission is never settled without the expenses and the cash.
build = env['ir.actions.server'].sudo().search([('name', '=', 'Staff statement: build')], limit=1)
for st in records:
    emp = st.sudo().x_employee_id  # sudo: the employee belongs to smbfoods and is not readable with only SMBF ticked
    emp_id = emp.id
    E = env['x_staff_entry'].sudo()
    L = env['x_commission_line'].sudo()
    # 3 Dec 2026 (owner): "Settle now" squares up everything to date (there is no period), so it is refused, with one pop-up
    # naming what is open, while this employee still has open entries:
    #   - entries waiting for the owner's review
    #   - cash still to collect on a delivery run dated today or earlier (a run planned for a later day does not block)
    #   - cash the driver says he handed to Melissa that she has not accepted yet on the tablet: until she does it sits on
    #     the driver's statement, and a settled entry can no longer move to hers. Blocks the driver, and Melissa herself.
    today = datetime.date.today()
    money = lambda v: '$%.2f' % abs(v or 0.0)
    problems = []
    review = E.search([('x_employee_id', '=', emp_id), ('x_state', '=', 'review')], order='x_date, id')
    if review:
        problems.append('%d waiting for your review (Entries: confirm or reject):\n%s' % (len(review), '\n'.join(['   - %s, %s' % (r.x_name or '', money(r.x_amount or r.x_input)) for r in review[:6]]) + ('\n   ...' if len(review) > 6 else '')))
    collect = E.search([('x_employee_id', '=', emp_id), ('x_state', '=', 'expected')], order='x_date, id').filtered(lambda r: not (r.x_run_id.x_date or r.x_date) or (r.x_run_id.x_date or r.x_date) <= today)
    if collect:
        problems.append('%d still to collect on a delivery run (the driver reports it, or it is marked not collected):\n%s' % (len(collect), '\n'.join(['   - %s, %s' % (r.x_name or '', money(r.x_expected or r.x_input)) for r in collect[:6]]) + ('\n   ...' if len(collect) > 6 else '')))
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
    s = env['x_staff_settlement'].sudo().create({'x_name': '%s - %s' % (emp.name, today.strftime('%d %b %Y')), 'x_date': today, 'x_employee_id': emp_id, 'x_commission': c, 'x_entries': e, 'x_net': round(c + e, 2), 'x_note': '%d commission line(s), %d ledger entr%s' % (len(com), len(ent), 'y' if len(ent) == 1 else 'ies')})
    com.write({'x_settled': True, 'x_settled_date': today, 'x_settlement_id': s.id})
    ent.write({'x_settled': True, 'x_settled_date': today, 'x_settlement_id': s.id})
    build.with_context(statement_employee=emp_id, statement_model='x_staff_statement', statement_res_id=st.id).run()