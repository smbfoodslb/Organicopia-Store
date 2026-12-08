# "Mark Ready" (owner, 8 Dec 2026): staff tap it on the shop tablet when an order is packed; the owner sees the time
# in the "Ready" column of Sales Orders, on the order, and in the delivery planner. One tap, no name asked.
# The Shop user only reads sales orders, so the write is done with sudo.
for order in records:
    if order.state != 'sale':
        raise UserError('Only a confirmed order can be marked Ready.')
    if not order.x_ready_at:
        order.sudo().write({'x_ready_at': datetime.datetime.now()})
