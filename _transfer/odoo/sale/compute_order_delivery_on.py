# sale.order.x_delivery_on "Scheduled delivery" (computed, stored): when the order is really planned to go out.
# Odoo's own "Delivery Date" on the order (commitment_date) is filled once, when the order is made (next day, noon),
# and does not follow when the delivery is replanned on the delivery order or by the delivery planner (owner, 2 Dec 2026).
#   still to deliver -> the earliest scheduled date of its open deliveries
#   all delivered    -> the date the last delivery was done
#   no delivery yet  -> the order's own Delivery Date
for o in self:
    outs = o.picking_ids.filtered(lambda p: p.picking_type_code == 'outgoing' and p.state != 'cancel')
    todo = outs.filtered(lambda p: p.state != 'done')
    done = outs.filtered(lambda p: p.state == 'done' and p.date_done)
    if todo:
        o['x_delivery_on'] = min(todo.mapped('scheduled_date'))
    elif done:
        o['x_delivery_on'] = max(done.mapped('date_done'))
    else:
        o['x_delivery_on'] = o.commitment_date
