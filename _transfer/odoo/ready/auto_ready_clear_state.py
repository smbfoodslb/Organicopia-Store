# An order that goes back to quotation or is cancelled is no longer Ready (owner, 8 Dec 2026).
for order in records:
    if order.x_ready_at and order.state != 'sale':
        order.sudo().write({'x_ready_at': False})
