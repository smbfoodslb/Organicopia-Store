# Clock in / out (tablet): start a fresh, empty form; earlier ones are removed so nobody's step stays open - SMB, 9 Dec 2026
C = env['x_staff_clock'].sudo()
C.search([]).unlink()
rec = C.create({'x_name': 'Clock in / out', 'x_step': 'ask'})
action = {'type': 'ir.actions.act_window', 'name': 'Clock in / out', 'res_model': 'x_staff_clock', 'view_mode': 'form', 'res_id': rec.id, 'target': 'current'}
