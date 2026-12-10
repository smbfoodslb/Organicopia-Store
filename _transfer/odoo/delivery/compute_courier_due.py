for order in self:
    due = 0.0
    if order.x_delivered_by in ('courier', 'courier_pickup') and order.x_courier_collects:
        invoiced = order.order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted')
        due = order.x_amount_open if invoiced else order.amount_total
    order['x_courier_due'] = max(due, 0.0)
