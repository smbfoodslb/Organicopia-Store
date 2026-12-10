# "Courier to pay us" (stored, computed): what the courier still owes us for an order it collects the money on =
# what the customer pays (the open invoice amount, or the order total while not invoiced) minus the courier's fee
# for this order (owner, 10 Dec 2026: couriers pay us net of their fee). 0 when the courier does not collect, and 0
# again once the invoice is paid.
for order in self:
    due = 0.0
    if order.x_delivered_by in ('courier', 'courier_pickup') and order.x_courier_collects:
        invoiced = order.order_line.invoice_lines.move_id.filtered(lambda m: m.state == 'posted')
        due = order.x_amount_open if invoiced else order.amount_total
        if due > 0.005:
            due = due - (order.x_courier_fee or 0.0)
    order['x_courier_due'] = max(due, 0.0)
