# Clock in / out on the shop tablet, inside the Odoo app (owner, 9 Dec 2026). Replaces Odoo's separate kiosk page.
# Step "ask": name + clock-in PIN (hr.employee.pin). The PIN is wiped from the record first thing and only compared here.
#   - not clocked in  -> an attendance is opened now and a large green confirmation is shown;
#   - clocked in      -> nothing is written yet: the form shows since when, what is still open under that name in the
#                        Team Ledger, and asks whether everything for today was entered ("Yes, clock me out" / "No, go back").
# Step "confirm" (the Yes button): the open attendance is closed now and a large confirmation is shown.
# A wrong PIN is shown as a red notice, not raised as an error (an error would undo the wipe).
# Attendances are written with mode "kiosk" (a shared tablet), as Odoo's own kiosk did.
TZ = timezone('Asia/Beirut')

def at(dt):
    return timezone('UTC').localize(dt).astimezone(TZ).strftime('%I:%M %p').lstrip('0')

def span(seconds):
    mins = int(seconds // 60)
    return ('%d h %02d min' % (mins // 60, mins % 60)) if mins >= 60 else ('%d min' % mins)

def box(kind, title, text):
    return '<div class="alert alert-%s" role="alert"><h1 class="mb-2">%s</h1><div class="fs-4">%s</div></div>' % (kind, title, text)

A = env['hr.attendance'].sudo()
for r in records.sudo():
    now = datetime.datetime.now()
    step = r.x_step or 'ask'
    if step == 'ask':
        typed = (r.x_pin or '').strip()
        if r.x_pin:
            r.write({'x_pin': False})
        emp = env['hr.employee'].sudo().browse(int(r.x_who)) if r.x_who else env['hr.employee']
        if not emp or not typed:
            r.write({'x_message': box('danger', 'Not done', 'Choose your name and type your PIN, then press Continue.')})
            continue
        if not emp.pin or emp.pin != typed:
            r.write({'x_message': box('danger', 'Wrong PIN', 'Nothing was recorded. Type the PIN you use to clock in and press Continue.')})
            continue
        first = (emp.name or '').split()[0]
        open_att = A.search([('employee_id', '=', emp.id), ('check_out', '=', False)], order='check_in desc', limit=1)
        if not open_att:
            A.create({'employee_id': emp.id, 'check_in': now, 'in_mode': 'kiosk'})
            r.write({'x_step': 'done', 'x_emp': emp.id, 'x_message': box('success', 'Clocked IN at %s' % at(now), 'Welcome, %s. Press Done so the next person can clock.' % first)})
            continue
        # clocked in: what is still open under this name
        items = []
        E = env['x_staff_entry'].sudo()
        waiting = E.search([('x_employee_id', '=', emp.id), ('x_state', '=', 'expected')])
        if waiting:
            items.append('%d customer payment(s) from deliveries not reported yet ($%.2f)' % (len(waiting), sum(waiting.mapped('x_input'))))
        Run = env['x_delivery_run'].sudo()
        for run in Run.search([('x_who', '=', str(emp.id)), ('x_state', '=', 'sent')]):
            items.append('%s is not finished ("Back at the shop" not tapped)' % (run.x_name or 'A delivery run'))
        if emp.id == 5:
            for run in Run.search([('x_handover', '=', 'wait5')]):
                items.append('Cash of %s was handed to you and is not accepted yet ($%.2f)' % (run.x_name or 'a run', run.x_handover_amount or 0.0))
        todo = ('<b>Still open under your name:</b><ul>%s</ul>' % ''.join('<li>%s</li>' % i for i in items)) if items else 'Nothing is open under your name in the Team Ledger.<br/>'
        text = 'You clocked in at %s (%s ago).<br/><br/>%s<br/><b>Did you enter everything for today in the Team Ledger?</b> Expenses you paid, vehicle use, customer money received.' % (at(open_att.check_in), span((now - open_att.check_in).total_seconds()), todo)
        r.write({'x_step': 'confirm', 'x_emp': emp.id, 'x_message': box('warning', '%s, clock out?' % first, text)})
    elif step == 'confirm':
        emp = env['hr.employee'].sudo().browse(r.x_emp or 0).exists()
        open_att = A.search([('employee_id', '=', emp.id), ('check_out', '=', False)], order='check_in desc', limit=1) if emp else A
        if not open_att:
            r.write({'x_step': 'done', 'x_message': box('danger', 'Not clocked out', 'No open clock-in was found. Press Done and start again.')})
            continue
        open_att.write({'check_out': now, 'out_mode': 'kiosk'})
        r.write({'x_step': 'done', 'x_message': box('success', 'Clocked OUT at %s' % at(now), 'Goodbye, %s. You worked %s since %s. Press Done so the next person can clock.' % ((emp.name or '').split()[0], span((now - open_att.check_in).total_seconds()), at(open_att.check_in)))})
