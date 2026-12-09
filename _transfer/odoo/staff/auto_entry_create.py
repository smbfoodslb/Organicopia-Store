# Staff ledger: tidy a new entry (SMB, 22 Nov 2026). Runs on create of x_staff_entry.
# x_amount is signed: + the company owes the employee (expense paid by them, vehicle use), - the employee holds
# company money (customer cash received, an advance). Vehicle use: km x $0.20 to the OWNER of the vehicle
# (Melissa's -> employee 5, Serge's -> employee 7); the SMBF Kangoo earns nothing and is kept as a km record.
_ls = env['x_ledger_setting'].sudo().search([], limit=1)
if not _ls:
    raise UserError('Set the rate per km first: Team Ledger > Rate per km.')
RATE_KM = _ls.x_rate_km  # Team Ledger > Rate per km (owner, 30 Nov 2026; was a fixed 0.20)
OWNER = {'melissa': 5, 'serge': 7}
LABEL = {'melissa': "Melissa's", 'serge': "Serge's", 'kangoo': 'SMBF Kangoo'}
for r in records.sudo():
    vals = {}
    # "Who" is a fixed list (Melissa 5, Serge 7) instead of the employee list: the employees belong to smbfoods and
    # the employee list is empty when only SMBF is ticked. The employee is set from it here.
    if r.x_who:
        r.write({'x_employee_id': int(r.x_who)})
    # A run the owner drives himself: its "To collect" entries have no employee, the owner holds his own money. They are
    # on nobody's statement and only serve to register the payment when he confirms them (owner, 25 Nov 2026).
    own_run = r.x_type == 'cash' and r.x_run_id and r.x_run_id.x_who == 'owner'
    # 9 Dec 2026: the same for cash the owner received himself at a pick-up in the shop (action_pickup_done.py)
    own_run = own_run or (r.x_type == 'cash' and bool(env.context.get('smb_owner_cash')))
    if not r.x_employee_id and not own_run:
        raise UserError('Choose the name.')
    if not r.x_state:
        vals['x_state'] = 'review'
    if not r.x_date and r.x_state != 'expected':  # a "To collect" entry gets its date when the money is received
        vals['x_date'] = datetime.date.today()
    if r.x_type == 'expense':
        if r.x_input <= 0:
            raise UserError('Enter the amount you paid.')
        # 27 Nov 2026: the same expense entered twice (same person, day, amount and description, not rejected) is refused
        same = env['x_staff_entry'].sudo().search([('id', '!=', r.id), ('x_type', '=', 'expense'), ('x_who', '=', r.x_who), ('x_date', '=', r.x_date or datetime.date.today()), ('x_state', 'in', ('review', 'confirmed'))])
        same = same.filtered(lambda o: abs(o.x_input - r.x_input) < 0.005 and (o.x_desc or '').strip().lower() == (r.x_desc or '').strip().lower())
        if same:
            raise UserError('This expense is already saved: "%s", $%.2f. It was not added a second time. If it really is another purchase, write something different in "What did you buy?".' % (r.x_desc or '', r.x_input))
        vals['x_amount'] = round(r.x_input, 2)
        vals['x_name'] = 'Expense: %s' % (r.x_desc or '')
    elif r.x_type == 'vehicle':
        if r.x_km <= 0:
            raise UserError('Enter the km driven.')
        if not r.x_vehicle:
            raise UserError('Choose the vehicle.')
        owner = OWNER.get(r.x_vehicle)
        vals['x_driver_id'] = r.x_employee_id.id
        vals['x_input'] = r.x_km
        vals['x_rate_km'] = RATE_KM if owner else 0.0
        vals['x_amount'] = round(r.x_km * RATE_KM, 2) if owner else 0.0
        vals['x_name'] = 'Vehicle use - %gkm, %s%s' % (r.x_km, LABEL[r.x_vehicle], ', driven by %s' % r.x_employee_id.name if owner and owner != r.x_employee_id.id else '')
        if owner:
            vals['x_employee_id'] = owner
    elif r.x_type == 'cash':
        inv = r.x_invoice_id
        sale = r.x_sale_id
        partner = inv.commercial_partner_id if inv else (r.x_partner_id or sale.partner_id.commercial_partner_id)
        ref = inv.name if inv else (sale.name if sale else '')
        vals['x_partner_id'] = partner.id
        vals['x_company_id'] = inv.company_id.id if inv else (sale.company_id.id if sale else False)
        vals['x_method'] = 'cash'  # Whish payments always go to the owner directly (owner, 22 Nov 2026)
        if r.x_state == 'expected':
            # made by the delivery run (action 1400): cash the driver should collect. Not on any statement until
            # the driver confirms it on the tablet (owner, 24 Nov 2026).
            vals['x_expected'] = round(r.x_input, 2)
            vals['x_amount'] = 0.0
            vals['x_name'] = 'To collect: %s%s' % (partner.name or '', ' - %s' % ref if ref else '')
        else:
            if r.x_input <= 0:
                raise UserError('Enter the amount received.')
            # the amount may be more than the invoice: the customer is paying off a balance (owner, 24 Nov 2026)
            vals['x_amount'] = -round(r.x_input, 2)
            vals['x_name'] = 'Cash received: %s%s' % (partner.name or '', ' - %s' % ref if ref else '')
    elif r.x_type == 'advance':
        if r.x_input > 0 and not r.x_amount:
            vals['x_amount'] = -round(r.x_input, 2)
        vals['x_name'] = 'Advance: %s' % (r.x_desc or '')
    else:
        if r.x_input and not r.x_amount:
            vals['x_amount'] = round(r.x_input, 2)
        vals['x_name'] = r.x_desc or 'Other'
    r.write(vals)