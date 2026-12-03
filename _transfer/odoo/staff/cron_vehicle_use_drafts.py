# Staff ledger: DRAFT journal entries for vehicle use (owner and accountant, 3 Dec 2026).
# Scheduled action, model x_staff_entry, run EVERY DAY. Nothing is ever posted here.
# Accountant's rules (Ali, 3 Dec 2026): kilometre reimbursements are booked in smbfoods on 62611001 Transportation &
# expenses on sales, with a breakdown by employee; the month's expense is dated on its last day; the cash settlement is
# its own entry on the day the statement was settled; everything stays a DRAFT for his review.
# Owner's rules (3 Dec 2026): a trip belongs to the month of its trip date. A month is drafted from the 2nd of the
# following month, and ONLY when no trip of that month is still waiting for his review: while one is, nothing is drafted
# for that month and the action simply tries again the next day. Whether a statement is settled does not hold the expense.
#   1. EXPENSE of a finished month: the confirmed vehicle-use entries dated in it (the owner of the car is the employee;
#      the company Kangoo has no amount and is left out). One entry dated on the last day of the month:
#      per employee, Dr 62611001 "Name - 217.8 km x $0.20" / Cr that employee's "Due to personnel" account (4211...).
#      A trip confirmed or entered after its month was drafted gets its own entry, marked "late addition".
#   2. SETTLEMENT: the vehicle-use entries whose statement has been settled. One entry per settlement day:
#      per employee, Dr "Due to personnel" / one Cr 53100002 Petty Cash for the total. Drafted the day after the settlement.
# Each ledger entry remembers the two journal entries it went into (x_acc_move_id, x_pay_move_id), so nothing is drafted
# twice. An employee with no "Due to personnel" account named after them is left out and named in the reference of the
# month's entry, for the accountant to open the account; they are picked up on a later run once it exists.
# Test only: context vehicle_today = 'YYYY-MM-DD' makes the action behave as if run on that day.
COMPANY = 1
today = datetime.date.today()
pretend = env.context.get('vehicle_today')
if pretend:
    today = datetime.date(int(pretend[:4]), int(pretend[5:7]), int(pretend[8:10]))
this_month = today.replace(day=1)
last_month = (this_month - datetime.timedelta(days=1)).replace(day=1)
E = env['x_staff_entry'].sudo()
Acc = env['account.account'].sudo().with_company(COMPANY)
Move = env['account.move'].sudo().with_company(COMPANY).with_context(allowed_company_ids=[COMPANY])
journal = env['account.journal'].sudo().search([('company_id', '=', COMPANY), ('type', '=', 'general')], order='id', limit=1)
expense = Acc.search([('code', '=', '62611001'), ('company_ids', 'in', [COMPANY])], limit=1)
cash = Acc.search([('code', '=', '53100002'), ('company_ids', 'in', [COMPANY])], limit=1)
due = lambda emp: Acc.search([('code', '=like', '4211%'), ('company_ids', 'in', [COMPANY]), ('name', 'ilike', (emp.name or 'x').split()[0])], limit=1)
made, held = [], []
if journal and expense and cash:
    # 1. expense of each finished month that still has confirmed trips not yet in a journal entry
    ents = E.search([('x_type', '=', 'vehicle'), ('x_state', '=', 'confirmed'), ('x_date', '<', this_month), ('x_amount', '>', 0), ('x_acc_move_id', '=', False)], order='x_date, id')
    for start in sorted(set([d.replace(day=1) for d in ents.mapped('x_date')])):
        if start == last_month and today.day < 2:
            continue
        end = datetime.date(start.year + (1 if start.month == 12 else 0), 1 if start.month == 12 else start.month + 1, 1) - datetime.timedelta(days=1)
        waiting = E.search_count([('x_type', '=', 'vehicle'), ('x_state', 'in', ('review', 'expected')), ('x_date', '>=', start), ('x_date', '<=', end)])
        if waiting:
            held.append('%s: %d trip(s) not confirmed yet' % (start.strftime('%Y-%m'), waiting))
            continue
        of_month = ents.filtered(lambda e: e.x_date >= start and e.x_date <= end)
        late = E.search_count([('x_type', '=', 'vehicle'), ('x_date', '>=', start), ('x_date', '<=', end), ('x_acc_move_id', '!=', False)])
        lines, done, missing, km_all = [], E, [], 0.0
        for emp in of_month.mapped('x_employee_id'):
            mine = of_month.filtered(lambda e: e.x_employee_id == emp)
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
            if late:
                ref += ' - late addition'
            if missing:
                ref += ' - NO "Due to personnel" account for: %s' % ', '.join(missing)
            mv = Move.create({'move_type': 'entry', 'company_id': COMPANY, 'journal_id': journal.id, 'date': end, 'ref': ref, 'line_ids': lines})
            done.write({'x_acc_move_id': mv.id})
            made.append(mv.id)
    # 2. settlements already made and not yet in a journal entry
    paid = E.search([('x_type', '=', 'vehicle'), ('x_state', '=', 'confirmed'), ('x_settled', '=', True), ('x_settled_date', '!=', False), ('x_settled_date', '<', today), ('x_amount', '>', 0), ('x_pay_move_id', '=', False)], order='x_settled_date, id')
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
log('Vehicle use drafts %s: made %s; held %s' % (today, made or 'nothing', held or 'nothing'), level='info')
