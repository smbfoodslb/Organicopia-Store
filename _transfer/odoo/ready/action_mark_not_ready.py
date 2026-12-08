# "Not ready" (owner, 8 Dec 2026): undoes "Mark Ready" (a tap by mistake).
for order in records:
    if order.x_ready_at:
        order.sudo().write({'x_ready_at': False})
