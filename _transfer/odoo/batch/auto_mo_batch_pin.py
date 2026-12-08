# Melissa's PIN on an entry of several manufacturing orders (on create / change of x_pin). Compared with her clock-in
# PIN with sudo and never kept: the box is emptied at once and only "accepted" is remembered until the orders are made.
MELISSA = 5
for b in records:
    typed = (b.x_pin or '').strip()
    if not b.x_pin:
        continue
    pin = env['hr.employee'].sudo().browse(MELISSA).pin
    if not pin or typed != pin:
        raise UserError("That is not Melissa's PIN.")
    # 8 Dec 2026 (owner, fewer steps): "Produced by" is filled with Melissa when left empty
    vals = {'x_pin': False, 'x_pin_ok': True}
    if not b.x_employee_id:
        vals['x_employee_id'] = MELISSA
    b.sudo().write(vals)
