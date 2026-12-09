# Salaries: DRAFT journal entries each month (owner, 9 Dec 2026). Scheduled action, model hr.employee, run every day.
# Nothing is ever posted here: the accountant reviews and posts.
# For each employee with a salary set on the employee form (Salary entry section):
#   - fixed salary (x_salary_usd): that amount;
#   - salary from the commission report (x_salary_commission): the commission lines dated in the month, less the amount
#     already paid through the other company (x_salary_less); never below zero.
# From the 2nd of the month, for the month before, in the employee's company:
#   1. EXPENSE dated on the last day of the month: Dr the employee's "Salaries" account (6311...) / Cr their
#      "Due to personnel" account (4211...). Ref "Salary for November 2026 - Name".
#   2. PAYMENT dated on the 2nd: Dr "Due to personnel" / Cr 53100002 Petty Cash. Ref "Payment of salary for ...".
# An entry is skipped when one with the same reference start already exists (any state), so nothing is drafted twice and
# an entry made by hand is respected. Months before the system parameter smb.salary.first_month (YYYY-MM) are never drafted.
# An employee whose accounts cannot be found by first name gets no entry and a to-do for the cron's user.
# Test only: context salary_today = 'YYYY-MM-DD' makes the action behave as if run on that day.
ICP = env['ir.config_parameter'].sudo()
today = datetime.date.today()
if env.context.get('salary_today'):
    pretend = env.context['salary_today']
    today = datetime.date(int(pretend[:4]), int(pretend[5:7]), int(pretend[8:10]))
first = today.replace(day=1)
end = first - datetime.timedelta(days=1)
start = end.replace(day=1)
month = start.strftime('%Y-%m')
first_month = ICP.get_param('smb.salary.first_month') or '9999-99'
if today.day >= 2 and month >= first_month:
    label = start.strftime('%B %Y')
    payday = first + datetime.timedelta(days=1)
    emps = env['hr.employee'].sudo().search(['|', ('x_salary_usd', '>', 0), ('x_salary_commission', '=', True)])
    for emp in emps:
        co = emp.company_id.id
        Acc = env['account.account'].sudo().with_company(co)
        Move = env['account.move'].sudo().with_company(co).with_context(allowed_company_ids=[co])
        journal = env['account.journal'].sudo().search([('company_id', '=', co), ('type', '=', 'general')], order='id', limit=1)
        cash = Acc.search([('code', '=', '53100002'), ('company_ids', 'in', [co])], limit=1)
        fname = (emp.name or 'x').split()[0]
        sal = Acc.search([('code', '=like', '6311%'), ('company_ids', 'in', [co]), ('name', 'ilike', fname)], limit=1)
        due = Acc.search([('code', '=like', '4211%'), ('company_ids', 'in', [co]), ('name', 'ilike', fname)], limit=1)
        ref = 'Salary for %s - %s' % (label, emp.name)
        pref = 'Payment of salary for %s - %s' % (label, emp.name)
        if not (journal and cash and sal and due):
            if not env['mail.activity'].sudo().search_count([('res_model', '=', 'hr.employee'), ('res_id', '=', emp.id), ('summary', '=', ref + ': accounts missing')]):
                emp.activity_schedule('mail.mail_activity_data_todo', user_id=env.user.id, summary=ref + ': accounts missing', note='No salary draft was made: a Salaries (6311...) or Due to personnel (4211...) account named after %s was not found.' % fname)
            continue
        note = ''
        amount = emp.x_salary_usd
        if emp.x_salary_commission:
            lines = env['x_commission_line'].sudo().search([('x_employee_id', '=', emp.id), ('x_date', '>=', start), ('x_date', '<=', end)])
            total = round(sum(lines.mapped('x_commission')), 2)
            amount = round(max(total - emp.x_salary_less, 0.0), 2)
            note = 'Commission %s: $%.2f, less $%.2f paid in the other company' % (label, total, emp.x_salary_less)
        if amount <= 0:
            continue
        if not Move.search_count([('company_id', '=', co), ('ref', '=like', ref + '%')]):
            Move.create({'move_type': 'entry', 'company_id': co, 'journal_id': journal.id, 'date': end, 'ref': ref + ((' (%s)' % note) if note else ''), 'line_ids': [
                (0, 0, {'account_id': sal.id, 'name': note or ref, 'debit': amount, 'credit': 0.0}),
                (0, 0, {'account_id': due.id, 'name': note or ref, 'debit': 0.0, 'credit': amount})]})
            if not Move.search_count([('company_id', '=', co), ('ref', '=like', pref + '%')]):
                Move.create({'move_type': 'entry', 'company_id': co, 'journal_id': journal.id, 'date': payday, 'ref': pref, 'line_ids': [
                    (0, 0, {'account_id': due.id, 'name': pref, 'debit': amount, 'credit': 0.0}),
                    (0, 0, {'account_id': cash.id, 'name': pref, 'debit': 0.0, 'credit': amount})]})
