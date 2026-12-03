# Staff ledger: monthly DRAFT journal entries for vehicle use (owner and accountant, 3 Dec 2026).
# Scheduled action, model x_staff_entry, run on the 1st of each month for the month just ended. It can also be run
# by hand for one month with the context key vehicle_month = 'YYYY-MM'.
# Accountant's rules (Ali, 3 Dec 2026): kilometre reimbursements are booked in smbfoods on 62611001 Transportation &
# expenses on sales, with a breakdown by employee; the month's expense is dated on its last day; the cash settlement is
# its own entry on the day the statement was settled; everything stays a DRAFT for his review. Nothing is ever posted here.
#   1. EXPENSE of the month: the confirmed vehicle-use entries dated in the month (the owner of the car is the employee;
#      the company Kangoo has no amount and is left out). One entry dated on the last day of the month:
#      per employee, Dr 62611001 "Name - 217.8 km x $0.20" / Cr that employee's "Due to personnel" account (4211...).
#   2. SETTLEMENT: the vehicle-use entries whose statement was settled during the month. One entry per settlement day:
#      per employee, Dr "Due to personnel" / one Cr 53100002 Petty Cash for the total.
# Each ledger entry remembers the two journal entries it went into (x_acc_move_id, x_pay_move_id), so nothing is drafted
# twice, whenever the action runs. An employee with no "Due to personnel" account named after them is left out and named
# in the reference, for the accountant to open the account. Trips still waiting for the owner's review are not included
# and are counted in the reference; they go into the entry of the month in which the action next runs after they are confirmed
# only if dated in that month, so confirm the month's trips before the 1st.
COMPANY = 1
today = datetime.date.today()
wanted = env.context.get('vehicle_month')
if wanted:
    y, m = int(wanted[:4]), int(wanted[5:7])
else:
    prev = today.replace(day=1) - datetime.timedelta(days=1)
    y, m = prev.year, prev.month
start = datetime.date(y, m, 1)
end = datetime.date(y + (1 if m == 12 else 0), 1 if m == 12 else m + 1, 1) - datetime.timedelta(days=1)
E = env['x_staff_entry'].sudo()
Acc = env['account.account'].sudo().with_company(COMPANY)
Move = env['account.move'].sudo().with_company(COMPANY).with_context(allowed_company_ids=[COMPANY])
journal = env['account.journal'].sudo().search([('company_id', '=', COMPANY), ('type', '=', 'general')], order='id', limit=1)
expense = Acc.search([('code', '=', '62611001'), ('company_ids', 'in', [COMPANY])], limit=1)
cash = Acc.search([('code', '=', '53100002'), ('company_ids', 'in', [COMPANY])], limit=1)
due = lambda emp: Acc.search([('code', '=like', '4211%'), ('company_ids', 'in', [COMPANY]), ('name', 'ilike', (emp.name or 'x').split()[0])], limit=1)
made = []
if journal and expense and cash:
    # 1. expense of the month
    ents = E.search([('x_type', '=', 'vehicle'), ('x_state', '=', 'confirmed'), ('x_date', '>=', start), ('x_date', '<=', end), ('x_amount', '>', 0), ('x_acc_move_id', '=', False)], order='x_date, id')
    waiting = E.search_count([('x_type', '=', 'vehicle'), ('x_state', '=', 'review'), ('x_date', '>=', start), ('x_date', '<=', end)])
    lines, done, missing, km_all = [], E, [], 0.0
    for emp in ents.mapped('x_employee_id'):
        mine = ents.filtered(lambda e: e.x_employee_id == emp)
        acc = due(emp)
        if not acc:
            missing.append(emp.name)
            continue
        rates = {}
        for e in mine:
            rates[e.x_rate_km or 0.0] = rates.get(e.x_rate_km or 0.0, 0.0) + (e.x_km or 0.0)
        label = ' + '.join(['%.1f km x $%.2f' % (rates[r], r) for r in sorted(rates, reverse=True)])
        amount = round(sum(mine.mapped('x_amount')), 2)
        km_all += sum(mine.mapped('x_km'))
        lines.append((0, 0, {'account_id': expense.id, 'name': '%s - %s' % (emp.name, label), 'debit': amount, 'credit': 0.0}))
        lines.append((0, 0, {'account_id': acc.id, 'name': '%s - vehicle use %s' % (emp.name, start.strftime('%B %Y')), 'debit': 0.0, 'credit': amount}))
        done |= mine
    if lines:
        ref = 'Vehicle use reimbursement - %s (%.1f km)' % (start.strftime('%B %Y'), km_all)
        if waiting:
            ref += ' - %d trip(s) still in review, not included' % waiting
        if missing:
            ref += ' - NO "Due to personnel" account for: %s' % ', '.join(missing)
        mv = Move.create({'move_type': 'entry', 'company_id': COMPANY, 'journal_id': journal.id, 'date': end, 'ref': ref, 'line_ids': lines})
        done.write({'x_acc_move_id': mv.id})
        made.append(mv.id)
    # 2. settlements made during the month
    paid = E.search([('x_type', '=', 'vehicle'), ('x_state', '=', 'confirmed'), ('x_settled', '=', True), ('x_settled_date', '>=', start), ('x_settled_date', '<=', end), ('x_amount', '>', 0), ('x_pay_move_id', '=', False)], order='x_settled_date, id')
    for day in sorted(set(paid.mapped('x_settled_date'))):
        of_day = paid.filtered(lambda e: e.x_settled_date == day)
        lines, done, total = [], E, 0.0
        for emp in of_day.mapped('x_employee_id'):
            mine = of_day.filtered(lambda e: e.x_employee_id == emp)
            acc = due(emp)
            if not acc:
                continue
            amount = round(sum(mine.mapped('x_amount')), 2)
            total += amount
            lines.append((0, 0, {'account_id': acc.id, 'name': '%s - vehicle use settled %s' % (emp.name, day.strftime('%d %b %Y')), 'debit': amount, 'credit': 0.0}))
            done |= mine
        if lines:
            lines.append((0, 0, {'account_id': cash.id, 'name': 'Settled in cash %s' % day.strftime('%d %b %Y'), 'debit': 0.0, 'credit': round(total, 2)}))
            mv = Move.create({'move_type': 'entry', 'company_id': COMPANY, 'journal_id': journal.id, 'date': day, 'ref': 'Payment of vehicle use reimbursement - settled %s' % day.strftime('%d %b %Y'), 'line_ids': lines})
            done.write({'x_pay_move_id': mv.id})
            made.append(mv.id)
log('Vehicle use drafts for %s: %s' % (start.strftime('%Y-%m'), made or 'nothing to draft'), level='info')
